import { MongoClient, ObjectId } from 'mongodb';
import dotenv from 'dotenv';
import path from 'path';
import { execSync } from 'child_process';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('MONGODB_URI is required (.env.local)');
  process.exit(1);
}

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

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
    const shipmentsCollection = db.collection('shipments');

    // Необов'язковий фільтр за датою замовлення: YYYY-MM-DD (один день)
    // або діапазон: YYYY-MM-DD YYYY-MM-DD (два аргументи)
    const parseDay = (value: string) => {
      const [year, month, day] = value.split('-').map(Number);
      if (!year || !month || !day) return null;
      return { start: new Date(year, month - 1, day, 0, 0, 0, 0), end: new Date(year, month - 1, day, 23, 59, 59, 999) };
    };
    const dateFromArg = process.argv[2];
    const dateToArg = process.argv[3];
    const saleFilter: Record<string, any> = { 'paymentInfo.types': 'cod' };
    if (dateFromArg) {
      const from = parseDay(dateFromArg);
      const to = dateToArg ? parseDay(dateToArg) : from;
      if (!from || !to) {
        console.error('Невірний формат дати. Використовуйте YYYY-MM-DD, напр.: 2026-12-21');
        console.error('Діапазон: node scripts/backfill-sale-control-payments.ts 2026-12-01 2026-12-23');
        process.exit(1);
      }
      saleFilter.saleDate = { $gte: from.start, $lte: to.end };
      console.log(`Фільтр за датою замовлення: ${dateFromArg}${dateToArg ? ` — ${dateToArg}` : ''}`);
    }

    // Усі замовлення з обраним способом оплати "cod" (накладений платіж)
    const sales = await salesCollection
      .find(saleFilter)
      .project({ invoiceIds: 1, paymentInfo: 1 })
      .toArray();

    console.log(`Знайдено замовлень з COD-оплатою: ${sales.length}`);
    if (sales.length === 0) return;

    // Збираємо всі invoiceIds і вантажимо відповідні накладні одним запитом
    const allInvoiceIds = new Set<string>();
    sales.forEach((sale: any) => {
      (sale.invoiceIds || []).forEach((id: any) => allInvoiceIds.add(id.toString()));
    });

    const objectIds = Array.from(allInvoiceIds)
      .filter((id) => OBJECT_ID_RE.test(id))
      .map((id) => new ObjectId(id));

    const shipments = objectIds.length
      ? await shipmentsCollection
          .find({ _id: { $in: objectIds } })
          .project({ afterpaymentOnGoodsCost: 1, senderName: 1 })
          .toArray()
      : [];

    const shipmentById = new Map<string, any>(
      shipments.map((s: any) => [s._id.toString(), s])
    );
    console.log(`Знайдено накладних: ${shipments.length}`);

    let updated = 0;
    let skipped = 0;
    let withoutControl = 0;

    for (const sale of sales as any[]) {
      const paymentInfo = sale.paymentInfo || {};
      let controlTotal = 0;
      const senderNames = new Set<string>();

      (sale.invoiceIds || []).forEach((id: any) => {
        const shipment = shipmentById.get(id.toString());
        if (!shipment) return;
        controlTotal += shipment.afterpaymentOnGoodsCost || 0;
        const senderName = (shipment.senderName || '').trim();
        if (senderName) senderNames.add(senderName);
      });

      if (controlTotal <= 0) {
        withoutControl++;
        continue;
      }

      const codSenderName = Array.from(senderNames).join(', ');
      const updates: Record<string, any> = {};
      if ((paymentInfo.controlAmount || 0) !== controlTotal) {
        updates['paymentInfo.controlAmount'] = controlTotal;
      }
      if (codSenderName && paymentInfo.codSenderName !== codSenderName) {
        updates['paymentInfo.codSenderName'] = codSenderName;
      }

      if (Object.keys(updates).length === 0) {
        skipped++;
        continue;
      }

      await salesCollection.updateOne({ _id: sale._id }, { $set: updates });
      updated++;
    }

    console.log('Готово.');
    console.log(`  оновлено замовлень: ${updated}`);
    console.log(`  без змін: ${skipped}`);
    console.log(`  без контрольної суми в накладних: ${withoutControl}`);
  } finally {
    await client.close();
    console.log('Відключено від MongoDB');
  }
}

main().catch((error) => {
  console.error('Помилка:', error);
  process.exit(1);
});
