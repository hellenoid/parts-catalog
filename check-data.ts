import { readCSV, type Part } from './app/lib/csv-import';

interface Item {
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

function convertRecord(part: Part): Item {
  return {
    itemNumber: part.itemNumber,
    images: part.images,
    name: part.name,
    brand: part.brand,
    model: part.model,
    body: part.body,
    equipment: part.equipment,
    engine: part.engine,
    year: part.year,
    position: part.position,
    side: part.side,
    donorNumber: part.donorNumber,
    price: part.price,
    supply: part.supply,
    color: part.color,
    manufacturer: part.manufacturer,
    manufacturerNumber: part.manufacturerNumber,
    crossNumbers: part.crossNumbers,
    comment: part.comment,
    note: part.note,
    condition: part.condition,
    marking: part.marking,
    section: part.section,
    textBlock: part.textBlock,
    createdAt: part.createdAt,
    availabilityFree: part.availabilityFree,
    availabilityReserved: part.availabilityReserved,
    availabilityExpected: part.availabilityExpected
  };
}

export async function checkData(filePath: string): Promise<Item[]> {
  const records = await readCSV(filePath);
  return records.map(convertRecord);
} 