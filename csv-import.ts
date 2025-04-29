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
  marking: string;
  section: string;
  textBlock: string;
  createdAt: string;
  availabilityFree: number;
  availabilityReserved: number;
  availabilityExpected: number;
}

export async function readCSV(filePath: string): Promise<Part[]> {
  const fileContent = fs.readFileSync(filePath, 'utf-8');
  const records = parse(fileContent, {
    columns: true,
    skip_empty_lines: true
  });

  return records.map((record: any) => ({
    itemNumber: record['Номер товара'],
    images: record['Превью'] ? record['Превью'].split(',').map((url: string) => url.trim()) : [],
    name: record['Запчасть'],
    brand: record['Марка'],
    model: record['Модель'],
    body: record['Кузов'],
    equipment: record['Комплектация'],
    engine: record['Двигатель'],
    year: record['Год выпуска'],
    position: record['Передний / Задний'],
    side: record['Левый / Правый'],
    donorNumber: record['Номер донора'],
    price: parseFloat(record['Цена']),
    supply: record['Поставка'],
    color: record['Цвет'],
    manufacturer: record['Производитель'],
    manufacturerNumber: record['Номер производителя'],
    crossNumbers: record['Кросс-номера'] ? record['Кросс-номера'].split(',').map((s: string) => s.trim()) : [],
    comment: record['Комментарий'],
    note: record['Заметка'],
    condition: record['Состояние'],
    marking: record['Маркировка'],
    section: record['Секция'],
    textBlock: record['Текстовый блок'],
    createdAt: record['Создан'],
    availabilityFree: parseInt(record['Украина (свободно)']) || 0,
    availabilityReserved: parseInt(record['Украина (резерв)']) || 0,
    availabilityExpected: parseInt(record['Украина (ожидается)']) || 0
  }));
}

export async function writeCSV(filePath: string, data: Part[]): Promise<void> {
  const output = stringify(data.map(part => ({
    ...part,
    images: part.images.join(', '),
    crossNumbers: part.crossNumbers.join(', ')
  })), {
    header: true,
    columns: {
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
      marking: 'Маркировка',
      section: 'Секция',
      textBlock: 'Текстовый блок',
      createdAt: 'Создан',
      availabilityFree: 'Украина (свободно)',
      availabilityReserved: 'Украина (резерв)',
      availabilityExpected: 'Украина (ожидается)'
    }
  });

  fs.writeFileSync(filePath, output);
} 
