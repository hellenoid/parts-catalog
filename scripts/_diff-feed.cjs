const fs = require('fs');
const dns = require('dns');
const uri = fs.readFileSync('.env.local', 'utf8').match(/MONGODB_URI=(.+)/)[1].trim();
const { MongoClient } = require('mongodb');
(async () => {
  const m = uri.match(/mongodb\+srv:\/\/([^:]+):([^@]+)@([^/]+)\/(.+)/);
  const [, u, p, h, r] = m;
  dns.setServers(['8.8.8.8', '1.1.1.1']);
  const recs = await dns.promises.resolveSrv('_mongodb._tcp.' + h);
  const hosts = recs.map(x => x.name + ':' + x.port).join(',');
  const c = new MongoClient('mongodb://' + u + ':' + p + '@' + hosts + '/' + r + '&authSource=admin&tls=true', { serverSelectionTimeoutMS: 15000 });
  await c.connect();
  const db = c.db('parts-catalog');
  const parts = db.collection('parts');

  const feedXml = fs.readFileSync('feed-6ad3ee81891d1cff64a489fd.xml', 'utf8');
  const feedIds = new Set([...feedXml.matchAll(/description>[^<]*?\s(\d{4,6})<\/description>/g)].map(x => x[1]));
  console.log('feed ids extracted:', feedIds.size);

  const docs = await parts.find({
    itemNumber: { $regex: '^[0-9]{5}$' },
    $expr: { $gt: [{ $toInt: '$itemNumber' }, 72115] }
  }).project({ itemNumber:1, price:1, manufacturerNumber:1, brand:1, model:1, availability:1, name:1 }).toArray();
  console.log('db >72115:', docs.length);

  const missing = docs.filter(d => !feedIds.has(d.itemNumber));
  console.log('missing from feed:', missing.length);
  for (const d of missing) {
    console.log(' -', d.itemNumber, '| price:', d.price, '| avail:', d.availability?.free, '|', d.brand, d.model, '|', (d.name||'').slice(0,40), '| mfr:', d.manufacturerNumber);
  }
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
