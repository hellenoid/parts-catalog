import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
import path from 'path';
import { execSync } from 'child_process';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('MONGODB_URI is required (.env.local)');
  process.exit(1);
}

// Node.js dns.resolveSrv (c-ares) на цій машині повертає ECONNREFUSED для Atlas SRV,
// тоді як nslookup працює. Будуємо mongodb:// seedlist URI з хостів SRV-відповіді.
function buildSrvFallbackUri(srvUri: string): string | null {
  try {
    const parsed = new URL(srvUri);
    const credentials = parsed.username
      ? `${parsed.username}:${parsed.password}@`
      : '';
    const srvName = `_mongodb._tcp.${parsed.hostname}`;
    const out = execSync(`nslookup -type=SRV ${srvName}`, { encoding: 'utf8' });
    const hosts = Array.from(out.matchAll(/svr hostname\s*=\s*(\S+)/g))
      .map((m) => `${m[1]}:27017`);
    if (hosts.length === 0) return null;
    const dbName = parsed.pathname.replace(/^\//, '') || 'test';
    const params = parsed.searchParams;
    if (!params.has('authSource')) params.set('authSource', 'admin');
    params.set('tls', 'true');
    return `mongodb://${credentials}${hosts.join(',')}/${dbName}?${params.toString()}`;
  } catch {
    return null;
  }
}

async function main() {
  let uri = MONGODB_URI!;
  let client = new MongoClient(uri);
  try {
    await client.connect();
  } catch (error: any) {
    if (uri.startsWith('mongodb+srv://')) {
      const fallback = buildSrvFallbackUri(uri);
      if (fallback) {
        console.log('SRV lookup недоступний, підключаюсь через seedlist URI...');
        uri = fallback;
        client = new MongoClient(uri);
        await client.connect();
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }

  try {
    await client.connect();
    console.log('Підключено до MongoDB');

    const db = client.db('parts-catalog');
    const salesCollection = db.collection('sales');

    // Необов'язковий фільтр за датою замовлення: YYYY-MM-DD (один день)
    // або діапазон: YYYY-MM-DD YYYY-MM-DD (два аргументи)
    const parseDay = (value: string) => {
      const [year, month, day] = value.split('-').map(Number);
      if (!year || !month || !day) return null;
      return { start: new Date(year, month - 1, day, 0, 0, 0, 0), end: new Date(year, month - 1, day, 23, 59, 59, 999) };
    };
    const dateFromArg = process.argv[2];
    const dateToArg = process.argv[3];
    const saleFilter: Record<string, any> = {
      'paymentInfo.types': 'fop',
    };
    if (dateFromArg) {
      const from = parseDay(dateFromArg);
      const to = dateToArg ? parseDay(dateToArg) : from;
      if (!from || !to) {
        console.error('Невірний формат дати. Використовуйте YYYY-MM-DD, напр.: 2026-12-21');
        console.error('Діапазон: npx ts-node scripts/backfill-sale-fop-amount.ts 2026-12-01 2026-12-23');
        process.exit(1);
      }
      saleFilter.saleDate = { $gte: from.start, $lte: to.end };
      console.log(`Фільтр за датою замовлення: ${dateFromArg}${dateToArg ? ` — ${dateToArg}` : ''}`);
    }

    // Кандидати: замовлення з "fop" у types (точний фільтр "тільки fop" — у коді нижче)
    const sales = await salesCollection
      .find(saleFilter)
      .project({ paymentInfo: 1, declaredValue: 1, saleNumber: 1 })
      .toArray();

    let updated = 0;
    let skipped = 0;
    let notPureFop = 0;
    let noAmount = 0;
    const samples: string[] = [];

    for (const sale of sales as any[]) {
      const paymentInfo = sale.paymentInfo || {};
      const types = paymentInfo.types || [];

      // Лише чиста оплата на ФОП — без накладеного платежу,
      // інакше declaredValue містить і контрольну частину
      if (!(types.length === 1 && types[0] === 'fop')) {
        notPureFop++;
        continue;
      }

      const declaredValue = sale.declaredValue || 0;
      if (declaredValue <= 0) {
        noAmount++;
        continue;
      }

      // Якщо fopAmount вже записаний і відрізняється — не чіпаємо (могла бути часткова оплата)
      if ((paymentInfo.fopAmount || 0) > 0) {
        skipped++;
        continue;
      }

      await salesCollection.updateOne(
        { _id: sale._id },
        { $set: { 'paymentInfo.fopAmount': declaredValue } }
      );
      updated++;
      if (samples.length < 10) samples.push(`${sale.saleNumber}: ${declaredValue}`);
    }

    console.log('Готово.');
    console.log(`  оновлено замовлень: ${updated}`);
    console.log(`  без змін (fopAmount вже є): ${skipped}`);
    console.log(`  пропущено (не чистий ФОП): ${notPureFop}`);
    console.log(`  без declaredValue: ${noAmount}`);
    if (samples.length > 0) console.log(`  приклади: ${samples.join(', ')}`);
  } finally {
    await client.close();
    console.log('Відключено від MongoDB');
  }
}

main().catch((error) => {
  console.error('Помилка:', error);
  process.exit(1);
});
