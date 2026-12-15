import connectToDatabase from '../app/api/lib/mongodb';
import mongoose from 'mongoose';

/**
 * Міграція: User.role (рядок) -> User.roles (масив рядків).
 *
 * Запуск: npx tsx scripts/migrate-user-roles.ts
 */
async function migrateUserRoles() {
  try {
    await connectToDatabase();
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error('MongoDB connection error');
    }

    const collection = db.collection('users');
    const users = await collection.find({}).toArray();

    let migrated = 0;
    let skipped = 0;

    for (const user of users) {
      const existingRoles = Array.isArray(user.roles)
        ? user.roles.filter((r: unknown): r is string => typeof r === 'string' && r.length > 0)
        : [];
      const legacyRole = typeof user.role === 'string' && user.role.length > 0 ? user.role : null;

      const roles = [...new Set([...existingRoles, ...(legacyRole ? [legacyRole] : [])])];

      const hasLegacyRole = user.role !== undefined;
      const rolesChanged =
        JSON.stringify([...existingRoles].sort()) !== JSON.stringify([...roles].sort());

      if (!hasLegacyRole && !rolesChanged) {
        skipped++;
        continue;
      }

      await collection.updateOne(
        { _id: user._id },
        {
          $set: { roles },
          ...(hasLegacyRole ? { $unset: { role: '' } } : {})
        }
      );
      migrated++;
    }

    console.log(`Міграція завершена: оновлено ${migrated}, без змін ${skipped}, всього ${users.length}`);
    process.exit(0);
  } catch (error) {
    console.error('Помилка міграції ролей:', error);
    process.exit(1);
  }
}

migrateUserRoles();
