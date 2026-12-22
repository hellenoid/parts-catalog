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

  // числові itemNumber > 72115 (5-значні)
  const gt5 = await parts.countDocuments({ itemNumber: { $regex: '^[0-9]{5,}$' }, $expr: { $gt: [{ $toInt: '$itemNumber' }, 72115] } });
  console.log('numeric itemNumber > 72115:', gt5);
  const around = await parts.find({ itemNumber: { $regex: '^72[0-9]{3}$' } }).project({ itemNumber: 1, createdAt: 1, updatedAt: 1, price: 1 }).sort({ itemNumber: 1 }).limit(5).toArray();
  console.log('around 72xxx:', JSON.stringify(around));
  const hi = await parts.find({ itemNumber: { $regex: '^[0-9]{5,}$' } }).project({ itemNumber: 1, createdAt: 1, updatedAt: 1 }).sort({ createdAt: -1 }).limit(10).toArray();
  console.log('recently created 5-digit:', JSON.stringify(hi, null, 1));
  // createdAt розподіл по днях за останні
  const byDay = await parts.aggregate([
    { $match: { createdAt: { $gte: new Date('2026-12-15') } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]).toArray();
  console.log('created per day:', JSON.stringify(byDay));
  // оновлені після sync
  const upd = await parts.countDocuments({ updatedAt: { $gte: new Date('2026-12-21T23:00:00Z') } });
  console.log('updatedAt >= 21.12 23:00 UTC:', upd);
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
