import type { Db, Collection, Document } from 'mongodb';

/**
 * Єдина функція для обчислення версії даних каталогу.
 * Використовується і при генерації XML (зберігається в Blob metadata),
 * і при перевірці актуальності файлу — формати мають збігатися.
 *
 * Версія чутлива до реальних змін:
 * - кількість документів (insert/delete)
 * - max(updatedAt) — лише серверний stamp (sync/sales/Mongoose).
 *   createdAt/priceChangedAt з Google Sheets навмисно НЕ входять:
 *   їхній парсинг/таймзона нестабільні і давали б «нову» версію без
 *   реальних змін каталогу → зайвий повний перезапис XML.
 * - partreferences (OE-дані потрапляють у фід через oe_* поля)
 * - conditionAssessments (довідник перекладів впливає на вивід)
 * - xmlExportConfigs (зміна маппінгів/фільтрів має інвалідовувати фід)
 */

const PARTS_VERSION_FIELDS = ['updatedAt'];
const REFERENCES_VERSION_FIELDS = ['updatedAt', 'createdAt'];
const CONFIGS_VERSION_FIELDS = ['updatedAt', 'createdAt'];

function normalizeMaxValue(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

async function maxFieldValues(
  collection: Collection<Document>,
  fields: string[]
): Promise<string[]> {
  const groupStage: Document = { _id: null };
  for (const field of fields) {
    groupStage[`max_${field}`] = { $max: `$${field}` };
  }

  const [result] = await collection.aggregate([{ $group: groupStage }]).toArray();
  if (!result) return fields.map(() => '');
  return fields.map((field) => normalizeMaxValue(result[`max_${field}`]));
}

export async function getCatalogDataVersion(db: Db): Promise<string> {
  const parts = db.collection('parts');
  const references = db.collection('partreferences');
  const configs = db.collection('xmlExportConfigs');
  const dictionary = db.collection('conditionAssessments');

  const [
    partsCount,
    referencesCount,
    configsCount,
    dictionaryCount,
    partsMax,
    referencesMax,
    configsMax,
  ] = await Promise.all([
    parts.estimatedDocumentCount(),
    references.estimatedDocumentCount(),
    configs.estimatedDocumentCount(),
    dictionary.estimatedDocumentCount(),
    maxFieldValues(parts, PARTS_VERSION_FIELDS),
    maxFieldValues(references, REFERENCES_VERSION_FIELDS),
    maxFieldValues(configs, CONFIGS_VERSION_FIELDS),
  ]);

  return [
    `parts:${partsCount}`,
    ...partsMax,
    `refs:${referencesCount}`,
    ...referencesMax,
    `dict:${dictionaryCount}`,
    `configs:${configsCount}`,
    ...configsMax,
  ].join('|');
}
