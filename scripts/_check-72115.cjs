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

  console.log('total parts:', await parts.countDocuments());
  // itemNumber — рядки; перевіримо діапазон числових номерів
  const gt = await parts.countDocuments({ itemNumber: { $gt: '72115' } });
  console.log('itemNumber > "72115" (string):', gt);
  const sample = await parts.find({ itemNumber: { $gt: '72115' } }).project({ itemNumber: 1, price: 1, createdAt: 1, updatedAt: 1 }).sort({ itemNumber: -1 }).limit(10).toArray();
  console.log('top by itemNumber:', JSON.stringify(sample, null, 1));
  // максимальний itemNumber
  const max = await parts.find({}).project({ itemNumber: 1 }).sort({ itemNumber: -1 }).limit(5).toArray();
  console.log('max itemNumbers:', max.map(d => d.itemNumber));
  // syncsettings
  const st = await db.collection('syncsettings').findOne({});
  console.log('syncsettings:', JSON.stringify({ lastSyncAt: st?.lastSyncAt, syncInProgress: st?.syncInProgress }));
  // hashes count
  console.log('hashes:', await db.collection('partsSyncHashes').countDocuments());
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
