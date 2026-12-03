/**
 * Одноразова міграція: вимикає orphaned legacy-прапорець permissions.shipments,
 * якщо View і Edit вимкнені. Також синхронізує shipments=true коли є view/edit.
 *
 * Запуск: npx tsx scripts/sync-shipments-permissions.ts
 */
import connectToDatabase from '../app/api/lib/mongodb';
import User from '../app/api/models/User';
import Role from '../app/api/models/Role';
import {
  syncShipmentsLegacyFlag,
  type ShipmentsPermissions,
} from '../app/lib/shipments-permissions';

type PermissionsMap = ShipmentsPermissions & Record<string, unknown>;

interface SyncableDocument {
  _id: unknown;
  name?: string;
  displayName?: string;
  set(path: string, value: unknown): unknown;
  toObject(): unknown;
  save(): Promise<unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function syncCollection<TDocument extends SyncableDocument>(
  docs: TDocument[],
  label: string
) {
  let updated = 0;

  for (const doc of docs) {
    const plainDoc = doc.toObject() as { permissions?: unknown };
    const permissions = isRecord(plainDoc.permissions) ? plainDoc.permissions : {};
    const current = { ...permissions } as PermissionsMap;
    const synced = syncShipmentsLegacyFlag(current);

    if (synced.shipments !== current.shipments) {
      doc.set('permissions', synced);
      await doc.save();
      updated += 1;
      console.log(
        `✅ ${label}: ${doc.name || doc.displayName || String(doc._id)} → shipments=${synced.shipments}`
      );
    }
  }

  console.log(`${label}: оновлено ${updated} з ${docs.length}`);
}

async function main() {
  try {
    await connectToDatabase();
    console.log('Підключено до бази даних');
    await syncCollection(await User.find({}), 'User');
    await syncCollection(await Role.find({}), 'Role');
    console.log('Міграція завершена');
    process.exit(0);
  } catch (error) {
    console.error('Помилка міграції:', error);
    process.exit(1);
  }
}

main();
