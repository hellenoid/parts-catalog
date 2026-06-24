export interface PartNameSource {
  nameUa?: string;
  name?: string;
  position?: string | null;
  side?: string | null;
  oeNameApplied?: boolean;
}

export function getPartBaseName(part: PartNameSource): string {
  return part.nameUa || part.name || '';
}

export function getPartPositionSideSuffix(part: PartNameSource): string {
  if (part.oeNameApplied) return '';
  return [part.position, part.side].filter(Boolean).join(' ');
}

export function getPartDisplayName(part: PartNameSource, options?: { capitalize?: boolean }): string {
  const baseName = getPartBaseName(part);
  const suffix = getPartPositionSideSuffix(part);
  let name = suffix ? `${baseName} ${suffix}`.trim() : baseName.trim();

  if (options?.capitalize && name.length > 0) {
    name = name.charAt(0).toUpperCase() + name.slice(1);
  }

  return name;
}
