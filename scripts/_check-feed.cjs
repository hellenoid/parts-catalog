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

  const agg = await parts.aggregate([
    { $match: { itemNumber: { $regex: '^[0-9]{5}$' } } },
    { $addFields: { n: { $toInt: '$itemNumber' } } },
    { $match: { n: { $gt: 72115 } } },
    { $group: { _id: { $cond: [{ $gt: ['$price', 0] }, 'price>0', 'price<=0'] }, n: { $sum: 1 } } }
  ]).toArray();
  console.log('>72115 price split:', JSON.stringify(agg));

  const sample = await parts.find({ itemNumber: { $regex: '^722[0-9]{2}$' } }).project({ itemNumber:1, price:1, availability:1, name:1 }).limit(8).toArray();
  console.log('722xx sample:', JSON.stringify(sample));

  const configs = await db.collection('xmlExportConfigs').find({}).project({ name:1, skipZeroPrice:1, skipUnpricedOeDuplicates:1, collection:1, isActive:1 }).toArray();
  console.log('configs:', JSON.stringify(configs, null, 1).slice(0, 4000));
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
