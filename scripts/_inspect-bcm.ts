import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
import mongoose from 'mongoose';

const SHARDS = [
  'ac-vlewxpj-shard-00-00.mgcijwx.mongodb.net',
  'ac-vlewxpj-shard-00-01.mgcijwx.mongodb.net',
  'ac-vlewxpj-shard-00-02.mgcijwx.mongodb.net',
];
function toDirectUri(uri: string): string {
  if (!uri.startsWith('mongodb+srv://')) return uri;
  const rest = uri.slice('mongodb+srv://'.length);
  const slash = rest.indexOf('/');
  const auth = rest.slice(0, slash);
  const creds = auth.slice(0, auth.lastIndexOf('@'));
  const tail = rest.slice(slash);
  const hosts = SHARDS.map((h) => `${h}:27017`).join(',');
  const extra = 'replicaSet=atlas-2uc5dh-shard-0&authSource=admin';
  const sep = tail.includes('?') ? '&' : '?';
  return `mongodb://${creds}@${hosts}${tail}${sep}${extra}`;
}

async function main() {
  await mongoose.connect(toDirectUri(process.env.MONGODB_URI || process.env.DATABASE_URL || ''), { serverSelectionTimeoutMS: 20000 });
  const db = mongoose.connection.db!;

  const pns = await db.collection('partnamedirectories')
    .find({ nameUA: /Блок керування бортовою/ }).toArray();
  console.log('=== partnamedirectories ===');
  for (const p of pns) {
    console.log(JSON.stringify({
      _id: p._id, nameUA: p.nameUA, nameRU: p.nameRU,
      altUA: p.alternativeNameUA, altRU: p.alternativeNameRU,
      group: p.group, category: p.category, component: p.component,
      groupId: p.groupId, subgroupId: p.subgroupId, componentId: p.componentId,
    }));
  }
  const ids = pns.map((p) => p._id);
  const refs = await db.collection('partreferences')
    .find({ partNameId: { $in: ids } })
    .project({ partNumber: 1, nameUA: 1, nameRU: 1, alternativeNameUA: 1, alternativeNameRU: 1, partNameId: 1, groupId: 1, subgroupId: 1, componentId: 1 })
    .toArray();
  console.log('=== refs linked (' + refs.length + ') ===');
  for (const r of refs) console.log(JSON.stringify(r));
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
