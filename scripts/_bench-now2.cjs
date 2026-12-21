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

  let t = Date.now();
  await db.command({ ping: 1 });
  console.log('ping:', Date.now() - t, 'ms');

  t = Date.now();
  await db.collection('parts').distinct('itemNumber');
  console.log('distinct:', (Date.now() - t) / 1000, 's');

  // write bench на тимчасовій колекції
  const bench = db.collection('_bench_tmp');
  await bench.deleteMany({});
  const docs = Array.from({ length: 500 }, (_, i) => ({ k: 'b' + i, v: 'x'.repeat(200) }));
  t = Date.now();
  await bench.insertMany(docs);
  console.log('insertMany 500:', (Date.now() - t) / 1000, 's');
  t = Date.now();
  await bench.bulkWrite(docs.map(d => ({ updateOne: { filter: { k: d.k }, update: { $set: { v: 'y'.repeat(200) } } } })));
  console.log('bulkWrite 500 updates:', (Date.now() - t) / 1000, 's');
  await bench.deleteMany({});
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
