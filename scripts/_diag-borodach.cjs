const { MongoClient, ObjectId } = require('mongodb');
const dotenv = require('dotenv');
const path = require('path');
const { execSync } = require('child_process');

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const SENDER_LIKE = process.argv[2] || 'Бородач';
const DATE_FROM = process.argv[3] || '2026-12-01';
const DATE_TO = process.argv[4] || '2026-12-23';

function buildSrvFallbackUri(srvUri) {
  try {
    const parsed = new URL(srvUri);
    const credentials = parsed.username ? `${parsed.username}:${parsed.password}@` : '';
    const srvName = `_mongodb._tcp.${parsed.hostname}`;
    const out = execSync(`nslookup -type=SRV ${srvName}`, { encoding: 'utf8' });
    const hosts = Array.from(out.matchAll(/svr hostname\s*=\s*(\S+)/g)).map((m) => `${m[1]}:27017`);
    if (!hosts.length) return null;
    const dbName = parsed.pathname.replace(/^\//, '') || 'test';
    const params = parsed.searchParams;
    if (!params.has('authSource')) params.set('authSource', 'admin');
    params.set('tls', 'true');
    return `mongodb://${credentials}${hosts.join(',')}/${dbName}?${params.toString()}`;
  } catch {
    return null;
  }
}

async function connect() {
  const uri = process.env.MONGODB_URI;
  try {
    const c = new MongoClient(uri);
    await c.connect();
    return c;
  } catch (e) {
    const fallback = buildSrvFallbackUri(uri);
    if (!fallback) throw e;
    const c = new MongoClient(fallback);
    await c.connect();
    return c;
  }
}

const parseDay = (v, end) => {
  const [y, m, d] = v.split('-').map(Number);
  return new Date(y, m - 1, d, end ? 23 : 0, end ? 59 : 0, end ? 59 : 0, end ? 999 : 0);
};

async function main() {
  const client = await connect();
  const db = client.db('parts-catalog');
  const senders = db.collection('senders');
  const shipments = db.collection('shipments');
  const sales = db.collection('sales');

  const sender = await senders.findOne({ name: { $regex: SENDER_LIKE, $options: 'i' } });
  if (!sender) {
    console.log('Відправника не знайдено:', SENDER_LIKE);
    await client.close();
    return;
  }
  console.log(`Відправник: ${sender.name} (${sender._id})`);

  const from = parseDay(DATE_FROM, false);
  const to = parseDay(DATE_TO, true);

  // 1) Всі накладні з післяплатою за recipientDateTime у періоді
  const npShipments = await shipments
    .find({
      senderId: sender._id,
      recipientDateTime: { $gte: from, $lte: to },
      afterpaymentOnGoodsCost: { $gt: 0 },
      status: { $ne: 'Відмова від отримання' },
    })
    .project({ documentNumber: 1, afterpaymentOnGoodsCost: 1, announcedPrice: 1, recipientDateTime: 1, senderName: 1 })
    .toArray();

  const npTotal = npShipments.reduce((s, x) => s + (x.afterpaymentOnGoodsCost || 0), 0);
  console.log(`\nНакладних з післяплатою у періоді: ${npShipments.length}, сума: ${npTotal.toFixed(2)} грн`);

  // 2) Замовлення, що посилаються на ці накладні
  const ids = npShipments.map((s) => s._id.toString());
  const objectIds = ids.filter((id) => /^[a-f\d]{24}$/i.test(id)).map((id) => new ObjectId(id));
  const linkedSales = await sales
    .find({
      $or: [
        { invoiceIds: { $in: ids } },
        { invoiceIds: { $in: objectIds } },
      ],
    })
    .project({ saleNumber: 1, saleDate: 1, status: 1, invoiceIds: 1, paymentInfo: 1 })
    .toArray();

  console.log(`Прив'язаних замовлень: ${linkedSales.length}`);

  const shipmentById = new Map(npShipments.map((s) => [s._id.toString(), s]));
  let paymentsTotal = 0;
  let controlTotal = 0;
  let noPaymentInfo = 0;
  let noCod = 0;

  for (const sale of linkedSales) {
    const pi = sale.paymentInfo || {};
    const types = Array.isArray(pi.types) ? pi.types : [];
    // Сума оплати у звіті для цього замовлення по цьому відправнику:
    // controlAmount (якщо cod) + fopAmount якщо fopSenderName збігається
    let saleControl = 0;
    let saleFop = 0;
    (sale.invoiceIds || []).forEach((id) => {
      const sh = shipmentById.get(id.toString());
      if (sh) saleControl += sh.afterpaymentOnGoodsCost || 0;
    });
    const inReport =
      (types.includes('cod') && (pi.controlAmount || 0) > 0 ? pi.controlAmount : 0) +
      (types.includes('fop') && (pi.fopSenderName || '').includes(SENDER_LIKE) ? pi.fopAmount || 0 : 0);
    paymentsTotal += inReport;
    controlTotal += types.includes('cod') ? pi.controlAmount || 0 : 0;
    if (!sale.paymentInfo) noPaymentInfo++;
    if (sale.paymentInfo && !types.includes('cod')) noCod++;

    console.log(
      `${sale.saleNumber || sale._id} | ${sale.saleDate ? new Date(sale.saleDate).toISOString().slice(0, 10) : '-'} | ` +
      `status=${sale.status} types=[${types.join(',')}] control=${pi.controlAmount ?? '-'} fop=${pi.fopAmount ?? '-'}(${pi.fopSenderName || '-'}) ` +
      `npSum=${saleControl.toFixed(2)} reportSum=${inReport.toFixed(2)}`
    );
  }

  console.log(`\nРазом у payments-звіті по цьому відправнику (орієнтовно): ${paymentsTotal.toFixed(2)} грн`);
  console.log(`controlAmount у замовленнях: ${controlTotal.toFixed(2)} грн`);
  console.log(`Замовлень без paymentInfo: ${noPaymentInfo}, без 'cod' у types: ${noCod}`);

  await client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
