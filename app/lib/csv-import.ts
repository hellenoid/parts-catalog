import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import * as fs from 'fs';
import * as path from 'path';

export interface Part {
  itemNumber: string;
  images: string[];
  name: string;
  brand: string;
  model: string;
  body: string;
  equipment: string;
  engine: string;
  year: string;
  position: string;
  side: string;
  donorNumber: string;
  price: number;
  supply: string;
  color: string;
  manufacturer: string;
  manufacturerNumber: string;
  crossNumbers: string[];
  comment: string;
  note: string;
  condition: string;
  conditionAssessment: string;
  marking: string;
  section: string;
  textBlock: string;
  createdAt: string;
  availability: {
    free: number;
    reserved: number;
    expected: number;
  };
}

export type CsvRecord = {
  [key: string]: string;
};

// Функція для перекладу conditionAssessment з RU на UA при імпорті
function translateConditionAssessmentFromCSV(value: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  
  // Переклад з RU на UA
  if (trimmed === 'С дефектами' || trimmed === 'с дефектами') {
    return 'Має дефекти';
  }
  if (trimmed === 'Требует ремонта' || trimmed === 'требует ремонта') {
    return 'Потребує ремонту';
  }
  // Якщо вже UA або інше значення, повертаємо як є
  return trimmed;
}

// Ключі для імпорту (як в Google Sheets)
const importKeys = {
  itemNumber: 'Номер товара',
  images: 'Превью',
  name: 'Запчасть',
  brand: 'Марка',
  model: 'Модель',
  body: 'Кузов',
  equipment: 'Комплектация',
  engine: 'Двигатель',
  year: 'Год выпуска',
  position: 'Передний / Задний',
  side: 'Левый / Правый',
  donorNumber: 'Номер донора',
  price: 'Цена',
  supply: 'Поставка',
  color: 'Цвет',
  manufacturer: 'Производитель',
  manufacturerNumber: 'Номер производителя',
  crossNumbers: 'Кросс-номера',
  comment: 'Комментарий',
  note: 'Заметка',
  condition: 'Состояние',
  conditionAssessment: 'Оценка состояния',
  marking: 'Маркировка',
  section: 'Секция',
  textBlock: 'Текстовый блок',
  createdAt: 'Создан',
  availabilityFree: 'Украина (свободно)',
  availabilityReserved: 'Украина (резерв)',
  availabilityExpected: 'Украина (ожидается)'
};

// Ключі для експорту (українською)
const exportKeys = {
  itemNumber: 'Номер товару',
  images: 'Зображення',
  name: 'Запчастина',
  brand: 'Марка',
  model: 'Модель',
  body: 'Кузов',
  equipment: 'Комплектація',
  engine: 'Двигун',
  year: 'Рік випуску',
  position: 'Передній / Задній',
  side: 'Лівий / Правий',
  donorNumber: 'Номер донора',
  price: 'Ціна',
  supply: 'Поставка',
  color: 'Колір',
  manufacturer: 'Виробник',
  manufacturerNumber: 'Номер виробника',
  crossNumbers: 'Крос-номери',
  comment: 'Коментар',
  note: 'Примітка',
  condition: 'Стан',
  conditionAssessment: 'Оцінка стану',
  marking: 'Маркування',
  section: 'Секція',
  textBlock: 'Текстовий блок',
  createdAt: 'Створено',
  availabilityFree: 'Україна (вільно)',
  availabilityReserved: 'Україна (резерв)',
  availabilityExpected: 'Україна (очікується)'
};

export async function readCSV(filePath: string): Promise<Part[]> {
  const fileContent = fs.readFileSync(filePath, 'utf-8');
  const records = parse(fileContent, {
    columns: true,
    skip_empty_lines: true
  }) as CsvRecord[];

  return records.map((record: CsvRecord) => ({
    itemNumber: record[importKeys.itemNumber] || '',
    images: record[importKeys.images] ? record[importKeys.images].split(',').map((url: string) => url.trim()) : [],
    name: record[importKeys.name] || '',
    brand: record[importKeys.brand] || '',
    model: record[importKeys.model] || '',
    body: record[importKeys.body] || '',
    equipment: record[importKeys.equipment] || '',
    engine: record[importKeys.engine] || '',
    year: record[importKeys.year] || '',
    position: record[importKeys.position] || '',
    side: record[importKeys.side] || '',
    donorNumber: record[importKeys.donorNumber] || '',
    price: parseFloat(record[importKeys.price]) || 0,
    supply: record[importKeys.supply] || '',
    color: record[importKeys.color] || '',
    manufacturer: record[importKeys.manufacturer] || '',
    manufacturerNumber: record[importKeys.manufacturerNumber] || '',
    crossNumbers: record[importKeys.crossNumbers] ? record[importKeys.crossNumbers].split(',').map((s: string) => s.trim()) : [],
    comment: record[importKeys.comment] || '',
    note: record[importKeys.note] || '',
    condition: record[importKeys.condition] || '',
    conditionAssessment: translateConditionAssessmentFromCSV(record[importKeys.conditionAssessment] || ''),
    marking: record[importKeys.marking] || '',
    section: record[importKeys.section] || '',
    textBlock: record[importKeys.textBlock] || '',
    createdAt: record[importKeys.createdAt] || '',
    availability: {
      free: parseInt(record[importKeys.availabilityFree]) || 0,
      reserved: parseInt(record[importKeys.availabilityReserved]) || 0,
      expected: parseInt(record[importKeys.availabilityExpected]) || 0
    }
  }));
}

export async function writeCSV(filePath: string, data: Part[]): Promise<void> {
  const output = stringify(data.map(part => ({
    ...part,
    images: part.images.join(', '),
    crossNumbers: part.crossNumbers.join(', ')
  })), {
    header: true,
    columns: exportKeys
  });

  fs.writeFileSync(filePath, output);
} 