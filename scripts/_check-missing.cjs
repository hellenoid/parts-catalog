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
  // усі >72115 з ціною і manufacturerNumber
  const docs = await parts.find({
    itemNumber: { $regex: '^[0-9]{5}$' },
    $expr: { $gt: [{ $toInt: '$itemNumber' }, 72115] }
  }).project({ itemNumber:1, price:1, manufacturerNumber:1, availability:1 }).toArray();
  const missing = docs.filter(d => { const n = parseInt(d.itemNumber); return n >= 72240 && n <= 72252; });
  console.log('72240-72252:', JSON.stringify(missing, null, 1));
  // чи є інший товар з тим же manufacturerNumber і price>0
  for (const d of missing.slice(0,5)) {
    const mfr = (d.manufacturerNumber||'').replace(/[^A-Za-z0-9]/g,'').toUpperCase();
    if (!mfr) continue;
    const others = await parts.find({ manufacturerNumber: d.manufacturerNumber, price: { $gt: 0 } }).project({ itemNumber:1, price:1 }).limit(5).toArray();
    console.log(d.itemNumber, 'price', d.price, 'mfr', d.manufacturerNumber, '-> priced dupes:', JSON.stringify(others));
  }
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
