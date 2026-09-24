const { MongoClient } = require('mongodb');
const dns = require('dns');
require('dotenv').config({ path: '.env.local' });

async function toStandardUri(srvUri) {
  const match = srvUri.match(/mongodb\+srv:\/\/([^:]+):([^@]+)@([^/]+)\/([^?]+)(\?.*)?/);
  const [, username, password, , database, queryString] = match;
  const fallbackHosts = [
    'ac-vlewxpj-shard-00-00.mgcijwx.mongodb.net:27017',
    'ac-vlewxpj-shard-00-01.mgcijwx.mongodb.net:27017',
    'ac-vlewxpj-shard-00-02.mgcijwx.mongodb.net:27017',
  ];
  let queryParams = queryString || '?retryWrites=true&w=majority';
  if (!queryParams.includes('authSource')) queryParams += (queryParams.includes('?') ? '&' : '?') + 'authSource=admin';
  if (!queryParams.includes('tls=')) queryParams += '&tls=true';
  return `mongodb://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${fallbackHosts.join(',')}/${database}${queryParams}`;
}

(async () => {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
  const uri = await toStandardUri(process.env.MONGODB_URI);
  const client = new MongoClient(uri, { maxPoolSize: 5 });
  await client.connect();
  const db = client.db();
  const projection = {
    manufacturerNumber: 1,
    brand: 1,
    price: 1,
    'availability.free': 1,
    nameUA: 1,
    nameUa: 1,
    name: 1,
    make: 1,
    model: 1,
    donorNumber: 1,
    condition: 1,
  };

  console.time('toArray');
  const parts = await db.collection('parts').find({}, { projection }).toArray();
  console.timeEnd('toArray');
  console.log('parts', parts.length);

  console.time('xml');
  const chunks = new Array(parts.length + 2);
  chunks[0] = '<?xml version="1.0" encoding="UTF-8"?>\n<products>\n';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const qty = p.availability?.free ?? 0;
    const desc = [p.nameUA || p.nameUa || p.name, p.make, p.model, p.donorNumber]
      .filter(Boolean)
      .join(' ');
    let cond = p.condition || '';
    const cl = cond.toLowerCase();
    if (cl.includes('бу') || cl.includes('б/у')) cond = 'БУ';
    else if (cl.includes('нова') || cl.includes('new')) cond = 'Нова';

    let item = `  <product>\n    <brand>${p.brand || ''}</brand>\n    <article>${p.manufacturerNumber || ''}</article>\n    <price>${p.price ?? ''}</price>\n`;
    if (qty) item += `    <quantity>${qty}</quantity>\n`;
    if (desc) item += `    <description>${desc}</description>\n`;
    if (cond && !String(cond).toLowerCase().includes('нова') && !String(cond).toLowerCase().includes('new')) {
      item += `    <condition>${cond}</condition>\n`;
    }
    item += '  </product>\n';
    chunks[i + 1] = item;
  }
  chunks[parts.length + 1] = '</products>\n';
  const xml = chunks.join('');
  console.timeEnd('xml');
  console.log('bytes', Buffer.byteLength(xml));
  await client.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
