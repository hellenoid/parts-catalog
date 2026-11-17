function getUserIdString(userId: any): string {
  if (!userId) return '';
  if (typeof userId === 'object' && userId !== null) {
    if ('_id' in userId) return String(userId._id);
    return String(userId);
  }
  return String(userId);
}

async function fixPayrollUsernames() {
  try {
    const dotenv = await import('dotenv');
    dotenv.config({ path: '.env.local' });
    dotenv.config();

    const { default: connectToDatabase } = await import('../app/api/lib/mongodb');
    const { default: Payroll } = await import('../app/api/models/Payroll');
    const { default: User } = await import('../app/api/models/User');

    await connectToDatabase();
    console.log('Підключено до бази даних');

    const candidates = await Payroll.find({
      $or: [
        { percentageUsers: { $exists: true, $ne: [] } },
        { users: { $exists: true, $ne: [] } }
      ]
    });

    const isMissing = (v: any) => v === undefined || v === null || v === '';
    const brokenPayrolls = candidates.filter((p) =>
      [...(p.percentageUsers || []), ...(p.users || [])].some(
        (u: any) => u && u.userId && isMissing(u.userName)
      )
    );

    console.log(`Знайдено ${brokenPayrolls.length} відомостей з відсутніми userName`);

    for (const payroll of brokenPayrolls) {
      const allEntries = [
        ...(payroll.percentageUsers || []).map((u: any) => ({ u })),
        ...(payroll.users || []).map((u: any) => ({ u }))
      ];

      const missing = allEntries
        .map(({ u }) => u)
        .filter((u: any) => u && u.userId && (u.userName === undefined || u.userName === null || u.userName === ''));
      if (missing.length === 0) continue;

      const ids = missing.map((u: any) => getUserIdString(u.userId));
      const users = await User.find({ _id: { $in: ids } }).select('name').lean();
      const nameById = new Map(users.map((u: any) => [u._id.toString(), u.name]));

      let changed = false;
      for (const u of missing) {
        const idStr = getUserIdString(u.userId);
        const populatedName =
          typeof u.userId === 'object' && u.userId !== null && 'name' in u.userId
            ? u.userId.name
            : undefined;
        u.userName = populatedName || nameById.get(idStr) || `User_${idStr}`;
        changed = true;
        console.log(`  ${payroll.year}-${payroll.month}: userId ${idStr} -> "${u.userName}"`);
      }

      if (changed) {
        payroll.markModified('percentageUsers');
        payroll.markModified('users');
        await payroll.save();
        console.log(`  Відомість ${payroll.year}-${payroll.month} збережено`);
      }
    }

    console.log('Готово');
  } catch (error) {
    console.error('Помилка при виправленні userName:', error);
  } finally {
    process.exit(0);
  }
}

fixPayrollUsernames();
