export interface ShipmentsPermissions {
  shipments?: boolean;
  shipmentsView?: boolean;
  shipmentsEdit?: boolean;
  shipmentsViewScope?: 'own' | 'all' | string;
}

/**
 * Доступ до перегляду відправок.
 * Legacy `shipments` враховується лише як fallback, поки дані не синхронізовані.
 */
export function canViewShipments(
  permissions: ShipmentsPermissions | null | undefined
): boolean {
  return !!(
    permissions?.shipmentsView ||
    permissions?.shipmentsEdit ||
    permissions?.shipments
  );
}

/** Доступ до створення/редагування відправок. */
export function canEditShipments(
  permissions: ShipmentsPermissions | null | undefined
): boolean {
  return !!(permissions?.shipmentsEdit || permissions?.shipments);
}

/**
 * Синхронізує legacy-прапорець `shipments` з View/Edit.
 * Після вимкнення View+Edit orphaned `shipments: true` більше не дає доступу.
 */
export function syncShipmentsLegacyFlag<T extends ShipmentsPermissions>(
  permissions: T
): T {
  const shipments = !!(permissions.shipmentsView || permissions.shipmentsEdit);
  if (permissions.shipments === shipments) {
    return permissions;
  }
  return { ...permissions, shipments };
}
