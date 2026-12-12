export interface PartNameSource {
  nameUa?: string;
  name?: string;
  position?: string | null;
  side?: string | null;
  oeNameApplied?: boolean;
  conditionAssessment?: string | null;
}

export function getPartBaseName(part: PartNameSource): string {
  return part.nameUa || part.name || '';
}

export function getPartPositionSideSuffix(part: PartNameSource): string {
  if (part.oeNameApplied) return '';
  return [part.position, part.side].filter(Boolean).join(' ');
}

// Функція для нормалізації першої букви (маленька тільки якщо наступна теж маленька)
export function normalizeFirstLetter(name: string): string {
  if (name.length > 1) {
    const firstChar = name.charAt(0);
    const secondChar = name.charAt(1);
    // Якщо перша буква велика і друга маленька -> робимо першу букву малою
    if (firstChar === firstChar.toUpperCase() && secondChar === secondChar.toLowerCase()) {
      return firstChar.toLowerCase() + name.slice(1);
    }
    // Якщо перша буква маленька і друга велика -> робимо першу букву великою
    else if (firstChar === firstChar.toLowerCase() && secondChar === secondChar.toUpperCase()) {
      return firstChar.toUpperCase() + name.slice(1);
    }
  } else if (name.length === 1) {
    // Якщо тільки одна буква, робимо її малою
    return name.toLowerCase();
  }
  return name;
}

const CONDITION_ASSESSMENT_TRANSLATIONS: Record<string, string> = {
  'с дефектами': 'Має дефекти',
  'требует ремонта': 'Потребує ремонту',
  'має дефекти': 'Має дефекти',
  'потребує ремонту': 'Потребує ремонту',
};

export function translateConditionAssessment(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return '';
  return CONDITION_ASSESSMENT_TRANSLATIONS[trimmed.toLowerCase()] ?? trimmed;
}

// Повертає суфікс "(має дефекти)" для додавання до назви запчастини
export function getPartConditionSuffix(part: PartNameSource): string {
  const assessment = translateConditionAssessment(part.conditionAssessment);
  if (!assessment) return '';
  const lowercased = assessment.charAt(0).toLowerCase() + assessment.slice(1);
  return `(${lowercased})`;
}

export function getPartDisplayName(part: PartNameSource, options?: { capitalize?: boolean }): string {
  const baseName = getPartBaseName(part);
  const suffix = getPartPositionSideSuffix(part);
  let name = suffix ? `${baseName} ${suffix}`.trim() : baseName.trim();

  // За замовчуванням нормалізуємо першу букву, якщо не вказано capitalize
  if (!options?.capitalize && name.length > 0) {
    name = normalizeFirstLetter(name);
  } else if (options?.capitalize && name.length > 0) {
    name = name.charAt(0).toUpperCase() + name.slice(1);
  }

  return name;
}
