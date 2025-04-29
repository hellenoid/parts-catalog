import { readCSV } from '@/csv-import';

interface Part {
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
