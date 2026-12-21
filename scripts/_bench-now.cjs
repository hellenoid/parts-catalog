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
  const hashes = db.collection('partsSyncHashes');

  let t = Date.now(); await db.command({ ping: 1 }); console.log('ping:', Date.now()-t, 'ms');
  t = Date.now(); await parts.findOne({}); console.log('findOne:', Date.now()-t, 'ms');
  t = Date.now(); const keys = await parts.distinct('itemNumber'); console.log('distinct:', keys.length, 'in', Date.now()-t, 'ms');
  t = Date.now(); const hd = await hashes.find({}).project({ itemNumber: 1, hash: 1, _id: 0 }).toArray(); console.log('hashes read:', hd.length, 'in', Date.now()-t, 'ms');
  t = Date.now(); const st = await db.command({ serverStatus: 1 }); console.log('serverStatus:', Date.now()-t, 'ms | uptime_h:', (st.uptime/3600).toFixed(1), '| connections:', st.connections.current, '| update ops:', st.opcounters.update);
  await c.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
