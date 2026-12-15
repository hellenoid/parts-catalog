/**
 * Допоміжні функції для роботи з ролями користувача.
 * Ролі зберігаються як масив рядків (User.roles), але для зворотної
 * сумісності з JWT та старими даними підтримується й один рядок.
 */

export function getUserRoles(value: unknown): string[] {
  const list = Array.isArray(value)
    ? value.filter((r): r is string => typeof r === 'string' && r.length > 0)
    : typeof value === 'string' && value.length > 0
      ? [value]
      : [];
  return [...new Set(list)];
}

export function hasAnyRole(rolesValue: unknown, wanted: readonly string[]): boolean {
  const roles = getUserRoles(rolesValue);
  return wanted.some((r) => roles.includes(r));
}

export function isSuperadminRole(rolesValue: unknown): boolean {
  return hasAnyRole(rolesValue, ['superadmin', 'super-admin']);
}

/** Витягує ролі з JWT-payload (підтримує і старий формат з полем role). */
export function getRolesFromPayload(payload: unknown): string[] {
  const p = payload as { roles?: unknown; role?: unknown } | null | undefined;
  return getUserRoles(p?.roles ?? p?.role);
}

/**
 * Ролі документа користувача: пріоритет у масиву roles,
 * інакше — легасі-поле role (до запуску міграції).
 */
export function resolveUserRoles(user: { roles?: unknown; role?: unknown } | null | undefined): string[] {
  const roles = getUserRoles(user?.roles);
  return roles.length > 0 ? roles : getUserRoles(user?.role);
}
