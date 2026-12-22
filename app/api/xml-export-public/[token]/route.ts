import { NextResponse, after } from 'next/server';
import { connectToDatabase } from '../../../lib/mongodb';
import { ObjectId } from 'mongodb';
import { getXmlFileUrl } from '../../lib/blob-storage';
import { getCatalogDataVersion } from '../../lib/catalog-data-version';
import {
  computeUnionSourceFields,
  createValuesContext,
  ensureValuesChunks,
  generateConfigFeedValues,
} from '../../lib/xml-feed-values';
import { acquireFeedLock, releaseFeedLock, renewFeedLock } from '../../lib/xml-feed-lock';
import { getFeedState } from '../../lib/xml-feed-state';

const DISPATCH_COLLECTION = 'xmlFeedDispatches';
// Мінімальний інтервал між dispatch-запитами на один конфіг: бот може
// вдаряти у публічний URL часто — не можна спамити GitHub Actions.
const DISPATCH_MIN_INTERVAL_MS = 20 * 60 * 1000;

/**
 * Делегує перегенерацію GitHub Actions замість локальної генерації на Vercel.
 * Vercel-функція вмирає по maxDuration=300s посеред values-рендеру, залишаючи
 * зомбі-lock, який блокує GH-run. GH не має ліміту часу — там values-шар
 * добудовується за один прохід.
 *
 * Повертає true, якщо регенерацію запитано (або запит нещодавно надсилався) —
 * локальну генерацію запускати не треба. False — fallback на локальний run.
 */
async function tryDispatchGitHubActions(db: any, configId: string): Promise<boolean> {
  const githubToken = process.env.GITHUB_TOKEN;
  if (!githubToken) return false;

  const now = new Date();
  const coll = db.collection(DISPATCH_COLLECTION);
  const existing = await coll.findOne({ key: configId }).catch(() => null);
  if (
    existing?.lastDispatchAt &&
    now.getTime() - new Date(existing.lastDispatchAt).getTime() < DISPATCH_MIN_INTERVAL_MS
  ) {
    return true; // вже запросували нещодавно — GH або ще працює, або щойно впав
  }
  await coll
    .updateOne({ key: configId }, { $set: { key: configId, lastDispatchAt: now } }, { upsert: true })
    .catch(() => {});

  const githubRepo = process.env.GITHUB_REPO || 'hellenoid/parts-catalog';
  try {
    const res = await fetch(
      `https://api.github.com/repos/${githubRepo}/actions/workflows/xml-feeds-sync.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${githubToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ref: 'main',
          inputs: { force_refresh: 'false', config_id: configId },
        }),
      }
    );
    if (res.status === 204) {
      console.log(`[public-feed] Dispatched config=${configId} to GitHub Actions`);
      return true;
    }
    console.error(`[public-feed] GitHub dispatch failed: ${res.status} ${await res.text()}`);
  } catch (error) {
    console.error('[public-feed] GitHub dispatch error:', error);
  }
  return false;
}

/**
 * Генерує XML на вимогу через values-пайплайн (спільні значення + компіляція).
 * Запускається в фоні через after(). Якщо інший entry point вже генерує —
 * пропускаємо: мета (свіжий фід) буде досягнута тим процесом.
 * Fallback, коли GitHub Actions недоступний (немає GITHUB_TOKEN).
 */
async function generateXmlOnDemand(db: any, configId: string, configName: string, config: any): Promise<void> {
  const jobId = new ObjectId();
  const jobStartTime = Date.now();
  const owner = `public-feed-${String(jobId)}`;

  console.log(`[public-feed-gen] Starting on-demand generation for ${configName}`);

  const updateJob = (fields: Record<string, any>) =>
    db.collection('xmlExportJobs').updateOne(
      { _id: jobId, status: 'running' },
      { $set: { ...fields, updatedAt: new Date() } }
    );

  try {
    // Створюємо джоб для відстеження
    await db.collection('xmlExportJobs').insertOne({
      _id: jobId,
      configId,
      status: 'running',
      progress: 'Етап 1/2: спільні значення',
      startedAt: new Date(),
      updatedAt: new Date(),
      source: 'on-demand',
    });

    // Розподілений lock: якщо GH cron / кнопка адмінки вже генерує — не дублюємо
    const locked = await acquireFeedLock(db, { owner, waitMs: 0 });
    if (!locked) {
      console.log(`[public-feed-gen] Feed lock busy, skipping on-demand generation for ${configName}`);
      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId, status: 'running' },
        {
          $set: {
            status: 'done',
            progress: 'Пропущено — генерація вже виконується',
            finishedAt: new Date(),
            updatedAt: new Date(),
          },
        }
      );
      return;
    }

    const heartbeat = setInterval(() => {
      renewFeedLock(db, owner).catch(() => {});
    }, 60_000);

    try {
      const unionSourceFields = await computeUnionSourceFields(db);
      const ctx = createValuesContext(unionSourceFields);
      ctx.heartbeat = () => renewFeedLock(db, owner).catch(() => {});

      await updateJob({ progress: 'Етап 1/2: оновлення спільних значень каталогу' });
      const ensured = await ensureValuesChunks(db, ctx);
      if (!ensured.ready) {
        throw new Error(`Values layer unavailable: ${ensured.reason || 'unknown'}`);
      }

      await updateJob({ progress: 'Етап 2/2: компіляція XML' });
      const dataVersion = await getCatalogDataVersion(db);
      const result = await generateConfigFeedValues(db, config, ctx, {
        dataVersion,
        onProgress: async (done: number, total: number) => {
          await updateJob({ progress: `Значення ${done}/${total}` });
        },
      });

      if (result.status === 'fallback') {
        throw new Error(`Values pipeline fallback: ${result.reason || 'unknown'}`);
      }

      const jobDuration = Date.now() - jobStartTime;
      console.log(`[public-feed-gen] ${configName}: ${result.status}, ${result.totalItems ?? 0} items, ${jobDuration}ms`);

      await db.collection('xmlExportJobs').updateOne(
        { _id: jobId, status: 'running' },
        {
          $set: {
            status: 'done',
            progress: 'Завершено',
            finishedAt: new Date(),
            updatedAt: new Date(),
            duration: jobDuration,
            size: result.size,
            url: result.url,
            bytes: result.size,
            dataVersion,
            partsCount: result.totalItems,
            lastDataUpdate: new Date().toISOString(),
          },
        }
      );
    } finally {
      clearInterval(heartbeat);
      await releaseFeedLock(db, owner);
    }

    console.log(`[public-feed-gen] Generation completed for ${configName}`);
  } catch (error) {
    console.error(`[public-feed-gen] Error generating ${configName}:`, error);

    await db.collection('xmlExportJobs').updateOne(
      { _id: jobId },
      {
        $set: {
          status: 'error',
          progress: 'Помилка',
          error: error instanceof Error ? error.message : 'Unknown error',
          finishedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );
  }
}

export const maxDuration = 300; // 5 хвилин (максимум для hobby плану Vercel)
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

function buildFeedHeaders(opts: {
  safeName: string;
  fromCache: boolean;
  stale?: boolean;
  generatedAt: number;
  dataVersion: string;
  etag: string;
}) {
  return {
    'Content-Type': 'application/xml; charset=utf-8',
    'Content-Disposition': `inline; filename="${opts.safeName}.xml"`,
    'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Last-Modified': new Date(opts.generatedAt).toUTCString(),
    ETag: opts.etag,
    'X-XML-Cache': opts.fromCache ? (opts.stale ? 'STALE' : 'HIT') : 'MISS',
    'X-XML-Generated-At': new Date(opts.generatedAt).toISOString(),
    'X-XML-Data-Version': opts.dataVersion,
  };
}



async function resolveFeed(token: string) {
  const db = await connectToDatabase();
  if (!db) {
    return { error: NextResponse.json({ error: 'Database connection failed' }, { status: 500 }) };
  }

  const link = await db.collection('xmlExportLinks').findOne({ token });
  if (!link) {
    return { error: NextResponse.json({ error: 'Link not found' }, { status: 404 }) };
  }
  if (!link.active) {
    return { error: NextResponse.json({ error: 'Link is inactive' }, { status: 403 }) };
  }

  // Автоматично видаляємо старі фільтри з посилань (міграція)
  if (link.filters) {
    await db.collection('xmlExportLinks').updateOne(
      { _id: link._id },
      { $unset: { filters: '' } }
    );
    delete link.filters;
  }

  const config = await db.collection('xmlExportConfigs').findOne({
    _id: new ObjectId(link.configId),
  });
  if (!config) {
    return { error: NextResponse.json({ error: 'Configuration not found' }, { status: 404 }) };
  }

  // Перевіряємо, чи є активний джоб генерации
  const activeJob = await db.collection('xmlExportJobs').findOne({
    configId: link.configId,
    status: { $in: ['queued', 'running'] }
  });

  return { db, link, config, activeJob };
}

function coldCacheResponse(req: Request) {
  const accept = req.headers.get('accept') || '';
  const wantsHtml = accept.includes('text/html');

  if (wantsHtml) {
    const html = `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="utf-8" />
  <title>XML ще не готовий</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem; line-height: 1.5; }
    a { color: #1565c0; }
  </style>
</head>
<body>
  <h1>XML ще не готовий</h1>
  <p>Повний фід потрібно згенерувати через:</p>
  <ul>
    <li>GitHub Actions (автоматично кожні 30 хвилин)</li>
    <li>Кнопку "Оновити XML цього фіда" в адмінці</li>
    <li>Кнопку "Генерувати всі фіди" в адмінці</li>
  </ul>
</body>
</html>`;
    return new NextResponse(html, {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Retry-After': '60',
        'Cache-Control': 'no-store',
      },
    });
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<error>
  <message>XML needs to be generated first. Use GitHub Actions or "Update XML" button in admin.</message>
  <code>CACHE_BUILDING</code>
</error>
`;
  return new NextResponse(body, {
    status: 503,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Retry-After': '60',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, If-None-Match, If-Modified-Since',
    },
  });
}

async function handleFeed(req: Request, token: string, withBody: boolean) {
  const resolved = await resolveFeed(token);
  if ('error' in resolved && resolved.error) return resolved.error;

  const { db, config, activeJob } = resolved as Exclude<
    Awaited<ReturnType<typeof resolveFeed>>,
    { error: NextResponse }
  >;

  console.log(`[public-feed] START token=${token.slice(0, 8)}... configId=${config._id} configName=${config.name} activeJob=${activeJob ? 'yes' : 'no'}`);

  const configIdStr = String(config._id);
  const configName = config.name || 'unnamed';

  // Пробуємо отримати з Blob Storage
  console.log(`[public-feed] Attempting to fetch from Blob Storage for configId=${configIdStr}, configName=${configName}`);
  const blobResult = await getXmlFileUrl(configIdStr, configName);
  if (blobResult) {
    // Перевіряємо, чи збігаються налаштування фільтрів з останньою генерацією.
    // Стан зберігається в Mongo (xmlFeedState) — Vercel Blob SDK не підтримує
    // custom metadata, тому blob.metadata недоступний.
    const configFlags = {
      onlyInStock: Boolean(config.onlyInStock),
      skipZeroPrice: Boolean(config.skipZeroPrice),
      skipUnpricedOeDuplicates: Boolean(config.skipUnpricedOeDuplicates),
    };
    const feedState = await getFeedState(db, configIdStr);

    const filtersChanged = !feedState
      || feedState.onlyInStock !== configFlags.onlyInStock
      || feedState.skipZeroPrice !== configFlags.skipZeroPrice
      || feedState.skipUnpricedOeDuplicates !== configFlags.skipUnpricedOeDuplicates;

    console.log(`[public-feed] Filter comparison: config=${JSON.stringify(configFlags)}, state=${feedState ? JSON.stringify({ onlyInStock: feedState.onlyInStock, skipZeroPrice: feedState.skipZeroPrice, skipUnpricedOeDuplicates: feedState.skipUnpricedOeDuplicates }) : 'missing'}, filtersChanged=${filtersChanged}`);

    // Якщо фільтри змінилися — делегуємо перегенерацію GitHub Actions
    // (без Vercel-ліміту 300s), fallback — локальна генерація в фоні.
    // В обох випадках повертаємо існуючий файл.
    if (filtersChanged) {
      console.log(`[public-feed] Filters changed, requesting regeneration`);

      if (!activeJob) {
        const delegated = await tryDispatchGitHubActions(db, configIdStr);
        if (!delegated) {
          console.log(`[public-feed] GitHub unavailable, starting local on-demand generation`);
          const generationPromise = generateXmlOnDemand(db, configIdStr, configName, config);
          after(() => generationPromise);
        }
      } else {
        console.log(`[public-feed] Active job exists, will wait for completion`);
      }
    }

    console.log(`[public-feed] Serving from Blob Storage: ${blobResult.url}`);

      // Отримуємо вміст файлу
      const blobResponse = await fetch(blobResult.url);
      if (blobResponse.ok) {
        const xmlContent = await blobResponse.text();

        const transliterate = (text: string): string => {
          const ukToEn: Record<string, string> = {
            'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'ґ': 'g',
            'д': 'd', 'е': 'e', 'є': 'ye', 'ж': 'zh', 'з': 'z',
            'и': 'y', 'і': 'i', 'ї': 'yi', 'й': 'y', 'к': 'k',
            'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p',
            'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f',
            'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
            'ь': '', 'ю': 'yu', 'я': 'ya',
            'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Ґ': 'G',
            'Д': 'D', 'Е': 'E', 'Є': 'Ye', 'Ж': 'Zh', 'З': 'Z',
            'И': 'Y', 'І': 'I', 'Ї': 'Yi', 'Й': 'Y', 'К': 'K',
            'Л': 'L', 'М': 'M', 'Н': 'N', 'О': 'O', 'П': 'P',
            'Р': 'R', 'С': 'S', 'Т': 'T', 'У': 'U', 'Ф': 'F',
            'Х': 'Kh', 'Ц': 'Ts', 'Ч': 'Ch', 'Ш': 'Sh', 'Щ': 'Shch',
            'Ь': '', 'Ю': 'Yu', 'Я': 'Ya'
          };
          return text.split('').map(char => ukToEn[char] || char).join('');
        };

        const safeName = transliterate(configName)
          .replace(/[^a-zA-Z0-9_\-\s]/g, '_')
          .replace(/\s+/g, '_')
          .trim();
        const etag = `"${blobResult.metadata.dataVersion}-${blobResult.metadata.generatedAt}-full"`;

        const headers = buildFeedHeaders({
          safeName,
          fromCache: true,
          stale: false,
          generatedAt: blobResult.metadata.generatedAt,
          dataVersion: blobResult.metadata.dataVersion,
          etag,
        });

        if (!withBody) {
          return new NextResponse(null, {
            status: 200,
            headers: {
              ...headers,
              'Content-Length': String(Buffer.byteLength(xmlContent)),
            },
          });
        }

        return new NextResponse(xmlContent, { headers });
      } else {
        console.error(`[public-feed] Failed to fetch from Blob URL: ${blobResult.url}, status: ${blobResponse.status}`);
      }
  } else {
    console.log(`[public-feed] No valid file found in Blob Storage`);
  }

  // Якщо файлу немає в Blob Storage — просимо GH згенерувати і повертаємо 503.
  // Наступні запити бота підхоплять готовий файл.
  console.log(`[public-feed] No valid Blob file, requesting generation, returning 503`);
  if (!activeJob) {
    await tryDispatchGitHubActions(db, configIdStr).catch(() => {});
  }
  return coldCacheResponse(req);
}

export async function HEAD(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    return await handleFeed(req, token, false);
  } catch (error) {
    console.error('Error in public XML HEAD:', error);
    return NextResponse.json({ error: 'Error generating XML' }, { status: 500 });
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  try {
    return await handleFeed(req, token, true);
  } catch (error) {
    console.error('Error generating public XML export:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Error generating XML', details }, { status: 500 });
  }
}
