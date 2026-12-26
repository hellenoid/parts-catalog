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
 * Automatic synchronization for all active senders.
 * This endpoint is called by the scheduler (cron) to synchronize shipments.
 *
 * Checks each active sender and synchronizes it when:
 * - The sender is active and has an API key
 * - It has document numbers or useAutoFetch is enabled
 * - Enough time has passed since the last synchronization (syncIntervalMinutes)
 */
export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    
    // Validate the secret key to protect internal calls
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) {
      return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 500 });
    }

    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Неавторизовано' }, { status: 401 });
    }
    
    // Load active senders that are ready for auto-sync:
    // they have document numbers or automatic getDocumentList fetching enabled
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
    
    // Synchronize each sender when its interval has elapsed
    for (const sender of senders) {
      const intervalMinutes = sender.syncIntervalMinutes || 30;
      const intervalMs = intervalMinutes * 60 * 1000;
      
      // Check whether this sender needs synchronization now
      let shouldSync = false;
      
      if (!sender.lastSyncAt) {
        // Never synchronized before, so sync immediately
        shouldSync = true;
        console.log(`[AutoSync] Відправник ${sender.name}: немає lastSyncAt, синхронізуємо одразу`);
      } else {
        const timeSinceLastSync = now.getTime() - new Date(sender.lastSyncAt).getTime();
        const timeSinceLastSyncMinutes = Math.round(timeSinceLastSync / 60000);
        
        console.log(`[AutoSync] Відправник ${sender.name}: інтервал ${intervalMinutes} хв, з останньої синхронізації пройшло ${timeSinceLastSyncMinutes} хв`);
        
        if (timeSinceLastSync >= intervalMs) {
          // Enough time has passed since the last sync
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
      
      // Run the synchronization request
      try {
        // Call the internal API through fetch using the public base URL
        const syncUrl = `${getPublicBaseUrl(request)}/api/np-shipments`;
        
        console.log(`[AutoSync] Викликаємо синхронізацію для ${sender.name}: ${syncUrl}`);
        
        const syncResponse = await fetch(syncUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            // Secret key for authenticating internal requests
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
      
      // Small delay between sender syncs to avoid overloading the API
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

