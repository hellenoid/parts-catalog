// Синхронізація запчастин надходжень з каталогом (колекція parts)
// Частини з чернеток відображаються в каталозі з availability.free = 0,
// після проведення документа кількість переходить у free.
//
// Мапінг: OE-номер запчастини (partNumber) -> manufacturerNumber каталогу.
// itemNumber каталогу — унікальний порядковий номер, генерується автоматично.

import { v2 as cloudinary } from 'cloudinary';
import connectDB from './mongodb';
import Part from '../models/Part';
import Incoming from '../models/Incoming';
import SystemConfig from '../models/SystemConfig';
import { getGlobalMaxPrtNumber } from './prtNumber';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const CONDITION_MAP: Record<string, string> = {
  used: 'Б/В',
  new: 'Нова'
};

const normalizeValue = (value?: string): string => {
  if (!value) return '';
  return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
};

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Пошук товару каталогу за OE-номером (manufacturerNumber)
const manufacturerFilter = (partNumber: string) => {
  const normalized = normalizeValue(partNumber);
  const regex = new RegExp(`^${escapeRegExp(partNumber.trim())}$`, 'i');
  return {
    $or: [
      { normalizedManufacturerNumber: normalized },
      { manufacturerNumber: regex }
    ]
  };
};

// Точний пошук рядка каталогу, створеного конкретним надходженням.
// Кожна запчастина надходження — окремий товар з унікальним itemNumber,
// навіть якщо в каталозі вже є ідентична за описом позиція.
const incomingPartFilter = (incomingId: string, partNumber: string) => ({
  incomingId,
  ...manufacturerFilter(partNumber)
});

const partNumberKey = (part: any): string =>
  (part?.partNumber || '').trim().toUpperCase();

// Видаляє зображення надходжень з Cloudinary за їхніми URL.
// Враховуємо лише файли з папки parts/incoming (наш формат завантаження);
// base64 dataUrl та чужі URL ігноруємо.
const INCOMING_IMAGE_PATH = /parts\/incoming\/([^?#]+?)(?:\.[a-zA-Z0-9]+)?(?:[?#]|$)/;

const deleteCloudinaryImages = async (urls: string[]): Promise<void> => {
  for (const url of urls || []) {
    if (typeof url !== 'string') continue;
    const match = url.match(INCOMING_IMAGE_PATH);
    if (!match) continue;
    try {
      await cloudinary.uploader.destroy(`parts/incoming/${match[1]}`);
    } catch (error) {
      console.error('Помилка видалення зображення з Cloudinary:', url, error);
    }
  }
};

// Генерує унікальний itemNumber для товарів надходжень.
// Використовується спільний лічильник PRT- (як для ручних позицій у продажах),
// щоб номери не перетинались з числовими артикулами Google Sheets.
const generateItemNumber = async (): Promise<string> => {
  const next = (await getGlobalMaxPrtNumber()) + 1;
  await SystemConfig.findOneAndUpdate(
    {},
    { $max: { lastPrtNumber: next } },
    { upsert: true }
  );
  return `PRT-${next}`;
};

// Створює товар з унікальним itemNumber; при колізії генерує новий.
// Повертає згенерований itemNumber.
const createCatalogPart = async (fields: any, extra: any = {}): Promise<string> => {
  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const itemNumber = await generateItemNumber();
    try {
      await Part.create({ ...fields, itemNumber, ...extra });
      return itemNumber;
    } catch (error: any) {
      if (error?.code === 11000) continue;
      throw error;
    }
  }
  throw new Error('Не вдалося згенерувати унікальний itemNumber');
};

// Перейменовує фото надходження в Cloudinary: parts/incoming/part-*
// -> parts/incoming/<itemNumber>/<itemNumber>-NN.
// Оновлює URL в каталозі та в документі надходження.
const organizeIncomingPartImages = async (
  incomingId: string,
  part: any,
  itemNumber: string
): Promise<void> => {
  const images: string[] = part.images || [];
  if (!images.length || !itemNumber) return;

  const folder = `parts/incoming/${itemNumber}`;
  const newImages: string[] = [];
  let changed = false;

  for (let i = 0; i < images.length; i++) {
    const url = images[i];
    const match = typeof url === 'string' ? url.match(INCOMING_IMAGE_PATH) : null;
    if (!match || match[1].startsWith(`${itemNumber}/`)) {
      newImages.push(url);
      continue;
    }

    const currentPublicId = `parts/incoming/${match[1]}`;
    const newPublicId = `${folder}/${itemNumber}-${String(i + 1).padStart(2, '0')}`;
    try {
      await cloudinary.uploader.rename(currentPublicId, newPublicId, { overwrite: true });
      newImages.push(url.replace(currentPublicId, newPublicId));
      changed = true;
    } catch (error) {
      console.error('Помилка переміщення зображення в Cloudinary:', currentPublicId, error);
      newImages.push(url);
    }
  }

  if (!changed) return;

  await Part.updateOne(incomingPartFilter(incomingId, (part.partNumber || '').trim()), {
    $set: { images: newImages }
  });
  if (part.id) {
    await Incoming.updateOne(
      { _id: incomingId, 'parts.id': part.id },
      { $set: { 'parts.$.images': newImages } }
    );
  }
};

// Поля каталогу, що оновлюються з даних надходження (без availability)
const catalogFieldsFromPart = (part: any) => {
  const oeNumber = (part.partNumber || '').trim();
  return {
    name: part.name || '',
    price: typeof part.price === 'number' ? part.price : 0,
    condition: CONDITION_MAP[part.condition] || part.condition || '',
    conditionAssessment: part.conditionAssessment || '',
    images: part.images || [],
    crossNumbers: part.crossNumbers || [],
    normalizedCrossNumbers: (part.crossNumbers || []).map(normalizeValue).filter(Boolean),
    manufacturerNumber: oeNumber,
    normalizedManufacturerNumber: normalizeValue(oeNumber),
    donorNumber: part.donorNumber || '',
    engine: part.engineCode || '',
    comment: part.description || '',
    note: part.notes || ''
  };
};

// Поля для оновлення ІСНУЮЧОГО товару каталогу:
// включаємо лише непорожні значення, щоб не затирати дані каталогу.
// Ціна оновлюється лише якщо в надходженні вона > 0.
const catalogUpdateFieldsFromPart = (part: any) => {
  const oeNumber = (part.partNumber || '').trim();
  const all = catalogFieldsFromPart(part);
  const update: Record<string, any> = {
    manufacturerNumber: oeNumber,
    normalizedManufacturerNumber: normalizeValue(oeNumber)
  };

  for (const [key, value] of Object.entries(all)) {
    if (key === 'manufacturerNumber' || key === 'normalizedManufacturerNumber' || key === 'price') continue;
    const isEmpty = value === '' || value === undefined || value === null ||
      (Array.isArray(value) && value.length === 0);
    if (!isEmpty) {
      update[key] = value;
    }
  }

  if (typeof part.price === 'number' && part.price > 0) {
    update.price = part.price;
  }

  return update;
};

// Створює або оновлює товар у каталозі для запчастини чернетки.
// availability не чіпаємо: новий товар отримує free = 0.
export const upsertCatalogPartForIncoming = async (incomingId: string, part: any): Promise<void> => {
  const partNumber = (part?.partNumber || '').trim();
  if (!partNumber) return;

  await connectDB();

  const filter = incomingPartFilter(incomingId, partNumber);
  const fields = catalogFieldsFromPart(part);

  const existing = await Part.findOne(filter).select('_id itemNumber images').lean();

  if (existing) {
    // Оновлюємо лише описові поля; incomingId не перезаписуємо,
    // щоб власником нового товару залишався той, хто його створив
    const oldImages: string[] = (existing as any).images || [];
    const newImages: string[] = part.images || [];
    await Part.updateOne(filter, { $set: catalogUpdateFieldsFromPart(part) });
    // Видаляємо зображення, прибрані з надходження, щоб не накопичувати сиріт у Cloudinary.
    // Порожній масив images не перезаписує старий (див. catalogUpdateFieldsFromPart),
    // тому чистимо лише коли новий список непорожній.
    const removedImages = newImages.length > 0
      ? oldImages.filter((url: string) => !newImages.includes(url))
      : [];
    if (removedImages.length > 0) {
      await deleteCloudinaryImages(removedImages);
    }
    await organizeIncomingPartImages(incomingId, part, (existing as any).itemNumber);
    return;
  }

  const itemNumber = await createCatalogPart(fields, {
    brand: '—',
    model: '—',
    availability: { free: 0, reserved: 0, expected: 0 },
    incomingId
  });
  await organizeIncomingPartImages(incomingId, part, itemNumber);
};

// Видаляє товар з каталогу, якщо він був створений цим надходженням
// і жодне інше чернеткове надходження його не використовує.
// Якщо інше надходження ще посилається — переприв'язує incomingId.
const removeCatalogPartIfOrphaned = async (incomingId: string, partNumber: string): Promise<void> => {
  const pn = partNumberKey({ partNumber });
  if (!pn) return;

  await connectDB();

  const catalogPart = await Part.findOne({
    ...incomingPartFilter(incomingId, partNumber),
    'availability.free': 0
  }).select('_id images').lean();

  if (!catalogPart) return;

  // Шукаємо інші чернетки, що містять цю запчастину
  const drafts = await Incoming.find({ status: 'draft', _id: { $ne: incomingId } }).lean();
  const otherIncoming = drafts.find((draft: any) =>
    (draft.parts || []).some((p: any) => partNumberKey(p) === pn)
  );

  if (otherIncoming) {
    await Part.updateOne(
      { _id: catalogPart._id },
      { $set: { incomingId: otherIncoming._id.toString() } }
    );
  } else {
    await Part.deleteOne({ _id: catalogPart._id });
    await deleteCloudinaryImages((catalogPart as any).images);
  }
};

// Синхронізує каталог після зміни масиву parts у надходженні.
// Додаємо/оновлюємо нові, прибираємо видалені, обробляємо зміну номера.
export const syncIncomingPartsDiff = async (
  incomingId: string,
  oldParts: any[],
  newParts: any[]
): Promise<void> => {
  const oldById = new Map((oldParts || []).map((p: any) => [p.id, p]));
  const newById = new Map((newParts || []).map((p: any) => [p.id, p]));

  for (const [id, newPart] of newById) {
    const oldPart = oldById.get(id);
    if (!oldPart) {
      await upsertCatalogPartForIncoming(incomingId, newPart);
    } else if (partNumberKey(oldPart) !== partNumberKey(newPart)) {
      await removeCatalogPartIfOrphaned(incomingId, oldPart.partNumber);
      await upsertCatalogPartForIncoming(incomingId, newPart);
    } else {
      // Номер не змінився — оновлюємо описові поля каталогу
      // (upsert також почистить видалені зображення в Cloudinary)
      await upsertCatalogPartForIncoming(incomingId, newPart);
    }
  }

  for (const [id, oldPart] of oldById) {
    if (!newById.has(id)) {
      await removeCatalogPartIfOrphaned(incomingId, oldPart.partNumber);
    }
  }
};

// Повторно створює каталогові позиції для всіх частин надходження
// (використовується при відкритті чернетки та відновленні скасованого)
export const restoreCatalogPartsForIncoming = async (incomingId: string, parts: any[]): Promise<void> => {
  for (const part of parts || []) {
    await upsertCatalogPartForIncoming(incomingId, part);
  }
};

// Проводить надходження: збільшує availability.free на кількість кожної запчастини.
// Товари, яких немає в каталозі, створюються одразу з потрібною кількістю.
export const postIncomingPartsToCatalog = async (incoming: any): Promise<void> => {
  await connectDB();

  for (const part of incoming.parts || []) {
    const partNumber = (part?.partNumber || '').trim();
    if (!partNumber) continue;

    const quantity = typeof part.quantity === 'number' ? part.quantity : 0;
    const filter = incomingPartFilter(incoming.id, partNumber);

    const existing = await Part.findOne(filter).select('_id').lean();

    if (existing) {
      await Part.updateOne(filter, {
        $inc: { 'availability.free': quantity }
        // incomingId навмисно не знімаємо: він захищає товар від видалення
        // під час синхронізації з Google Sheets
      });
    } else {
      const itemNumber = await createCatalogPart(catalogFieldsFromPart(part), {
        brand: '—',
        model: '—',
        availability: { free: quantity, reserved: 0, expected: 0 },
        incomingId: incoming.id
      });
      await organizeIncomingPartImages(incoming.id, part, itemNumber);
    }
  }
};

// Повернення проведеного надходження в чернетки.
// Перевіряє, що кожен товар ще є в каталозі та його кількість не менша
// за внесену (напр. не продана). apply=false — лише валідація.
export const revertIncomingPartsFromCatalog = async (
  incoming: any,
  apply: boolean
): Promise<{ ok: boolean; problems: string[] }> => {
  await connectDB();

  const problems: string[] = [];
  const decrements: { filter: any; quantity: number }[] = [];

  for (const part of incoming.parts || []) {
    const partNumber = (part?.partNumber || '').trim();
    if (!partNumber) continue;

    const quantity = typeof part.quantity === 'number' ? part.quantity : 0;
    const label = `${part.name || partNumber} (${partNumber})`;
    const filter = incomingPartFilter(incoming.id, partNumber);

    const catalogPart = await Part.findOne(filter)
      .select('itemNumber availability.free')
      .lean();

    if (!catalogPart) {
      problems.push(`${label} — товар відсутній у каталозі`);
      continue;
    }

    const free = (catalogPart as any).availability?.free ?? 0;
    if (free < quantity) {
      problems.push(`${label} — в наявності ${free} шт., потрібно ${quantity} (частина могла бути продана)`);
      continue;
    }

    decrements.push({ filter, quantity });
  }

  if (problems.length > 0 || !apply) {
    return { ok: problems.length === 0, problems };
  }

  for (const { filter, quantity } of decrements) {
    await Part.updateOne(filter, { $inc: { 'availability.free': -quantity } });
  }

  return { ok: true, problems: [] };
};

// Прибирає каталогові позиції надходження (скасування або видалення).
// Позиції, вже проведені в stock (без incomingId), не чіпаються.
export const cleanupIncomingPartsFromCatalog = async (incomingId: string, parts: any[]): Promise<void> => {
  for (const part of parts || []) {
    const partNumber = (part?.partNumber || '').trim();
    if (!partNumber) continue;
    await removeCatalogPartIfOrphaned(incomingId, partNumber);
  }
};
