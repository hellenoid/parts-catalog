export type ToolKey =
  | 'partReferences'
  | 'partNames'
  | 'currencyRates'
  | 'avtoproLinks'
  | 'conditionAssessments'
  | 'translations'
  | 'groups'
  | 'subgroups'
  | 'partComponents'
  | 'brandModels'
  | 'years'
  | 'siteSections'
  | 'exportConfig'
  | 'xmlExportConfig'
  | 'marketplaceTemplates'
  | 'payroll'
  | 'advertisingExpenses'
  | 'auctions';

export interface ToolDefinition {
  key: ToolKey;
  label: string;
  href: string;
}

export interface ToolCategory {
  key: string;
  label: string;
  tools: ToolDefinition[];
}

export const TOOL_CATEGORIES: ToolCategory[] = [
  {
    key: 'data',
    label: 'Дані',
    tools: [
      { key: 'partReferences', label: 'OE база запчастин', href: '/admin/part-references' },
      { key: 'partNames', label: 'Довідник найменувань', href: '/admin/part-names' },
      { key: 'currencyRates', label: 'Курси валют', href: '/admin/currency-rates' },
      { key: 'avtoproLinks', label: 'Посилання на avtopro.ua', href: '/admin/avtopro-links' },
      { key: 'conditionAssessments', label: 'Оцінки стану', href: '/admin/condition-assessments' },
      { key: 'translations', label: 'Переклади', href: '/admin/translations' }
    ]
  },
  {
    key: 'classification',
    label: 'Класифікація',
    tools: [
      { key: 'groups', label: 'Групи запчастин', href: '/admin/groups' },
      { key: 'subgroups', label: 'Підгрупи запчастин', href: '/admin/subgroups' },
      { key: 'partComponents', label: 'Запчастини (деталі)', href: '/admin/part-components' }
    ]
  },
  {
    key: 'siteSections',
    label: 'Розділи для сайту',
    tools: [
      { key: 'brandModels', label: 'Марки та моделі', href: '/admin/brand-models' },
      { key: 'years', label: 'Роки випуску', href: '/admin/years' },
      { key: 'siteSections', label: 'Розділи сайту', href: '/admin/site-sections' }
    ]
  },
  {
    key: 'export',
    label: 'Експорт та інтеграції',
    tools: [
      { key: 'exportConfig', label: 'Експорт CSV', href: '/admin/export-config' },
      { key: 'xmlExportConfig', label: 'Експорт XML', href: '/admin/xml-export-config' },
      { key: 'marketplaceTemplates', label: 'Шаблони маркетплейсів', href: '/admin/marketplace-templates' }
    ]
  },
  {
    key: 'accounting',
    label: 'Облік',
    tools: [
      { key: 'payroll', label: 'Зарплатна відомість', href: '/settings/payroll' },
      { key: 'advertisingExpenses', label: 'Витрати на рекламу', href: '/settings/advertising-expenses' },
      { key: 'auctions', label: 'Аукціони', href: '/auctions' }
    ]
  }
];

export const ALL_TOOL_KEYS: ToolKey[] = TOOL_CATEGORIES.flatMap((category) =>
  category.tools.map((tool) => tool.key)
);

export type ToolsAccessMap = Partial<Record<ToolKey, boolean>>;

export interface ToolsPermissions {
  tools?: boolean;
  toolsAccess?: ToolsAccessMap | null;
}

/**
 * Перевіряє доступ до конкретного інструменту.
 * - tools === false → доступу немає;
 * - toolsAccess відсутній (null/undefined) → tools=true дає доступ до всіх інструментів (сумісність);
 * - toolsAccess заданий → доступ лише до інструментів зі значенням true.
 */
export function hasToolAccess(
  permissions: ToolsPermissions | null | undefined,
  tool: ToolKey
): boolean {
  if (!permissions?.tools) {
    return false;
  }

  const access = permissions.toolsAccess;
  // Порожній об'єкт {} трактую як null — доступ до всіх інструментів
  if (access === null || access === undefined || (typeof access === 'object' && Object.keys(access).length === 0)) {
    return true;
  }

  return access[tool] === true;
}

/** Повертає список ключів інструментів, до яких є доступ. */
export function getAccessibleToolKeys(
  permissions: ToolsPermissions | null | undefined
): ToolKey[] {
  if (!permissions?.tools) {
    return [];
  }

  const access = permissions.toolsAccess;
  // Порожній об'єкт {} трактую як null — доступ до всіх інструментів
  if (access === null || access === undefined || (typeof access === 'object' && Object.keys(access).length === 0)) {
    return ALL_TOOL_KEYS;
  }

  return ALL_TOOL_KEYS.filter((key) => access[key] === true);
}
