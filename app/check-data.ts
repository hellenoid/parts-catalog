import { readCSV } from '../../csv-import';

interface Item {
  itemNumber: string;
  images: string[];
  name: string;
  brand: string;
  model: string;
  body?: string;
  equipment?: string;
  engine?: string;
  year?: string;
  position?: string;
  side?: string;
  donorNumber?: string;
  price: number;
  supply?: string;
  color?: string;
  manufacturer?: string;
  manufacturerNumber?: string;
  crossNumbers?: string[];
  comment?: string;
  note?: string;
  condition?: string;
  marking?: string;
}

interface CsvRecord {
  [key: string]: string;
}

function convertRecord(record: CsvRecord): Item {
  return {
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
    marking: record['Маркировка']
  };
}

export async function checkData(filePath: string): Promise<Item[]> {
  const records = await readCSV(filePath);
  return records.map(convertRecord);
} 