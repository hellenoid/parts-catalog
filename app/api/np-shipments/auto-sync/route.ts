import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/app/api/lib/mongodb';
import Sender from '@/app/api/models/Sender';

interface SyncDetail {
  sender: string;
  status: 'success' | 'skipped' | 'error';
  reason?: string;
  intervalMinutes?: number;
  lastSyncAt?: Date | string | null;
  saved?: number;
  updated?: number;
  synced?: number;
  errors?: number;
  error?: string;
}

function getPublicBaseUrl(request: NextRequest): string {
  const configuredUrl = process.env.NEXT_PUBLIC_BASE_URL || process.env.VERCEL_URL;

  if (configuredUrl) {
    return configuredUrl.startsWith('http')
      ? configuredUrl.replace(/\/$/, '')
      : `https://${configuredUrl.replace(/\/$/, '')}`;
  }

  return request.url.split('/api')[0].replace(/\/$/, '');
}

/**
 * Автоматична синхронізація всіх активних відправників
 * Цей endpoint викликається планувальником (cron) для синхронізації відправлень
 * 
 * Перевіряє кожного активного відправника і синхронізує його, якщо:
 * - Відправник активний і має API ключ
 * - Є номери документів або увімкнено useAutoFetch
 * - Пройшло достатньо часу з останньої синхронізації (відповідно до syncIntervalMinutes)
 */
export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    
    // Перевірка секретного ключа для захисту від несанкціонованих викликів
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) {
      return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 500 });
    }

    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }
    
    // Отримуємо всіх активних відправників, готових до автосинхронізації:
    // зі списком ЕН або з увімкненим автоматичним отриманням через getDocumentList
    const senders = await Sender.find({
      isActive: true,
      apiKey: { $exists: true, $ne: '' },
      $or: [
        { documentNumbers: { $exists: true, $ne: [], $not: { $size: 0 } } },
        { useAutoFetch: true }
      ]
    });
    
    if (senders.length === 0) {
      return NextResponse.json({
        message: 'Немає активних відправників для синхронізації',
        synced: 0,
        skipped: 0
      });
    }
    
    const now = new Date();
    const results = {
      synced: 0,
      skipped: 0,
      errors: [] as string[],
      details: [] as SyncDetail[]
    };
    
    // Синхронізуємо кожного відправника, якщо потрібно
    for (const sender of senders) {
      const intervalMinutes = sender.syncIntervalMinutes || 30;
      const intervalMs = intervalMinutes * 60 * 1000;
      
      // Перевіряємо, чи потрібна синхронізація
      let shouldSync = false;
      
      if (!sender.lastSyncAt) {
        // Якщо ніколи не синхронізували, синхронізуємо
        shouldSync = true;
        console.log(`[AutoSync] Відправник ${sender.name}: немає lastSyncAt, синхронізуємо одразу`);
      } else {
        const timeSinceLastSync = now.getTime() - new Date(sender.lastSyncAt).getTime();
        const timeSinceLastSyncMinutes = Math.round(timeSinceLastSync / 60000);
        
        console.log(`[AutoSync] Відправник ${sender.name}: інтервал ${intervalMinutes} хв, з останньої синхронізації пройшло ${timeSinceLastSyncMinutes} хв`);
        
        if (timeSinceLastSync >= intervalMs) {
          // Пройшло достатньо часу
          shouldSync = true;
          console.log(`[AutoSync] Відправник ${sender.name}: пройшло достатньо часу, синхронізуємо`);
        }
      }
      
      if (!shouldSync) {
        const timeUntilNextSync = intervalMs - (now.getTime() - new Date(sender.lastSyncAt!).getTime());
        const timeUntilNextSyncMinutes = Math.round(timeUntilNextSync / 60000);
        results.skipped++;
        results.details.push({
          sender: sender.name,
          status: 'skipped',
          reason: `Наступна синхронізація через ${timeUntilNextSyncMinutes} хв`,
          intervalMinutes: intervalMinutes,
          lastSyncAt: sender.lastSyncAt
        });
        console.log(`[AutoSync] Відправник ${sender.name}: пропускаємо, наступна синхронізація через ${timeUntilNextSyncMinutes} хв`);
        continue;
      }
      
      // Виконуємо синхронізацію
      try {
        // Викликаємо внутрішній API через fetch (з базовим URL)
        const syncUrl = `${getPublicBaseUrl(request)}/api/np-shipments`;
        
        console.log(`[AutoSync] Викликаємо синхронізацію для ${sender.name}: ${syncUrl}`);
        
        const syncResponse = await fetch(syncUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            // Додаємо секретний ключ для автентифікації внутрішніх викликів
            'X-Internal-Request': 'true',
            'X-Auto-Sync': 'true',
            'Authorization': `Bearer ${cronSecret}`
          },
          body: JSON.stringify({
            senderId: sender._id.toString()
          }),
          redirect: 'follow'
        });
        
        if (syncResponse.ok) {
          const syncData = await syncResponse.json();
          results.synced++;
          results.details.push({
            sender: sender.name,
            status: 'success',
            saved: syncData.saved || 0,
            updated: syncData.updated || 0
          });
        } else {
          const errorData = await syncResponse.json();
          results.errors.push(`${sender.name}: ${errorData.error || 'Помилка синхронізації'}`);
          results.details.push({
            sender: sender.name,
            status: 'error',
            error: errorData.error || 'Помилка синхронізації'
          });
        }
      } catch (error: any) {
        results.errors.push(`${sender.name}: ${error.message || 'Мережева помилка'}`);
        results.details.push({
          sender: sender.name,
          status: 'error',
          error: error.message || 'Мережева помилка'
        });
      }
      
      // Додаємо невелику затримку між синхронізаціями, щоб не перевантажувати API
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    return NextResponse.json({
      message: `Синхронізація завершена: ${results.synced} синхронізовано, ${results.skipped} пропущено`,
      synced: results.synced,
      skipped: results.skipped,
      errors: results.errors.length > 0 ? results.errors : undefined,
      details: results.details,
      timestamp: now.toISOString()
    });
  } catch (error: any) {
    console.error('Помилка автоматичної синхронізації:', error);
    return NextResponse.json(
      { 
        error: 'Помилка автоматичної синхронізації', 
        details: error.message 
      },
      { status: 500 }
    );
  }
}

