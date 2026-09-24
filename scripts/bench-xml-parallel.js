const { MongoClient, ObjectId } = require('mongodb');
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
  if (!queryParams.includes('authSource')) queryParams += '&authSource=admin';
  if (!queryParams.includes('tls=')) queryParams += '&tls=true';
  return `mongodb://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${fallbackHosts.join(',')}/${database}${queryParams}`;
}

function splitObjectIdRange(firstId, lastId, parts) {
  const start = Buffer.from(firstId.toString(), 'hex');
  const end = Buffer.from(lastId.toString(), 'hex');
  // Use first 8 bytes (timestamp+machine) as number-ish split via BigInt
  const startN = BigInt('0x' + firstId.toString());
  const endN = BigInt('0x' + lastId.toString());
  const step = (endN - startN) / BigInt(parts);
  const bounds = [];
  for (let i = 0; i < parts; i++) {
    const from = startN + step * BigInt(i);
    const to = i === parts - 1 ? endN + 1n : startN + step * BigInt(i + 1);
    bounds.push({
      from: ObjectId.createFromHexString(from.toString(16).padStart(24, '0')),
      to: ObjectId.createFromHexString(to.toString(16).padStart(24, '0')),
    });
  }
  return bounds;
}

(async () => {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
  const uri = await toStandardUri(process.env.MONGODB_URI);
  const client = new MongoClient(uri, { maxPoolSize: 16 });
  await client.connect();
  const db = client.db();
  const col = db.collection('parts');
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

  const WORKERS = 8;
  console.time('bounds');
  const [first] = await col.find({}, { projection: { _id: 1 } }).sort({ _id: 1 }).limit(1).toArray();
  const [last] = await col.find({}, { projection: { _id: 1 } }).sort({ _id: -1 }).limit(1).toArray();
  const bounds = splitObjectIdRange(first._id, last._id, WORKERS);
  console.timeEnd('bounds');
  console.log('workers', WORKERS);

  console.time('parallel');
  const batches = await Promise.all(
    bounds.map(({ from, to }, i) =>
      col
        .find(
          i === WORKERS - 1 ? { _id: { $gte: from, $lte: last._id } } : { _id: { $gte: from, $lt: to } },
          { projection }
        )
        .toArray()
    )
  );
  console.timeEnd('parallel');
  const parts = batches.flat();
  console.log('parts', parts.length);

  await client.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
