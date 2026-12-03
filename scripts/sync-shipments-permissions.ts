/**
 * Одноразова міграція: вимикає orphaned legacy-прапорець permissions.shipments,
 * якщо View і Edit вимкнені. Також синхронізує shipments=true коли є view/edit.
 *
 * Запуск: npx tsx scripts/sync-shipments-permissions.ts
 */
import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';
import Role from '../app/api/models/Role';
import { syncShipmentsLegacyFlag } from '../app/lib/shipments-permissions';

async function syncCollection(Model: typeof User | typeof Role, label: string) {
  const docs = await Model.find({});
  let updated = 0;

  for (const doc of docs) {
    if (!doc.permissions) continue;
    const current = doc.permissions.toObject?.() ?? { ...doc.permissions };
    const synced = syncShipmentsLegacyFlag(current);
    if (synced.shipments !== current.shipments) {
      doc.permissions.shipments = synced.shipments;
      await doc.save();
      updated += 1;
      console.log(`✅ ${label}: ${doc.name || doc.displayName || doc._id} → shipments=${synced.shipments}`);
    }
  }

  console.log(`${label}: оновлено ${updated} з ${docs.length}`);
}

async function main() {
  try {
    await connectToDatabase();
    console.log('Підключено до бази даних');
    await syncCollection(User as any, 'User');
    await syncCollection(Role as any, 'Role');
    console.log('Міграція завершена');
    process.exit(0);
  } catch (error) {
    console.error('Помилка міграції:', error);
    process.exit(1);
  }
}

main();
