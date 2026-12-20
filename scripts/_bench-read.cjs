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
  const col = c.db('parts-catalog').collection('parts');

  // швидкість читання: $in на 1000 ключів
  const keys = (await col.distinct('itemNumber')).slice(0, 1000);
  let t = Date.now();
  const docs = await col.find({ itemNumber: { $in: keys } }).toArray();
  console.log('find $in 1000 full docs:', docs.length, 'in', (Date.now() - t), 'ms');

  // читання з легкою проєкцією (itemNumber + priceChangedAt + умови)
  t = Date.now();
  const docs2 = await col.find({ itemNumber: { $in: keys } }).project({ itemNumber: 1, priceChangedAt: 1, price: 1 }).toArray();
  console.log('find $in 1000 light projection:', docs2.length, 'in', (Date.now() - t), 'ms');

  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
