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
  const cols = await db.listCollections().toArray();
  console.log('collections:', cols.map(x => x.name).join(', '));
  for (const name of ['partsSyncHashes', 'carsSyncHashes']) {
    try {
      const n = await db.collection(name).countDocuments();
      const idx = await db.collection(name).indexes();
      console.log(name, 'count:', n, '| indexes:', idx.map(i => i.name).join(', '));
    } catch (e) { console.log(name, 'ERR', e.message); }
  }
  const s = await db.collection('syncsettings').findOne({});
  console.log('syncsettings:', JSON.stringify({ syncInProgress: s?.syncInProgress, syncStartedAt: s?.syncStartedAt, lastSyncAt: s?.lastSyncAt }));
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
