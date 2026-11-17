import User from '../models/User';

function getUserIdString(userId: any): string {
  if (!userId) return '';
  if (typeof userId === 'object' && userId !== null) {
    if ('_id' in userId) return String(userId._id);
    return String(userId);
  }
  return String(userId);
}

/**
 * Fills missing `userName` in payroll.percentageUsers entries.
 * Legacy records may lack userName, which fails Mongoose `required`
 * validation on any save() of the Payroll document.
 * Returns true if any entry was updated.
 */
export async function ensurePercentageUserNames(payroll: any): Promise<boolean> {
  const list = payroll?.percentageUsers;
  if (!Array.isArray(list) || list.length === 0) {
    return false;
  }

  const missing = list.filter((pu: any) => pu && !pu.userName && pu.userId);
  if (missing.length === 0) {
    return false;
  }

  const ids = missing.map((pu: any) => getUserIdString(pu.userId));
  const users = await User.find({ _id: { $in: ids } }).select('name').lean();
  const nameById = new Map(users.map((u: any) => [u._id.toString(), u.name]));

  let changed = false;
  for (const pu of list) {
    if (!pu || pu.userName || !pu.userId) continue;
    const populatedName =
      typeof pu.userId === 'object' && pu.userId !== null && 'name' in pu.userId
        ? pu.userId.name
        : undefined;
    const idStr = getUserIdString(pu.userId);
    pu.userName = populatedName || nameById.get(idStr) || `User_${idStr}`;
    changed = true;
  }

  if (changed && typeof payroll.markModified === 'function') {
    payroll.markModified('percentageUsers');
  }

  return changed;
}
