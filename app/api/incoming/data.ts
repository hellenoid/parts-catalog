// Спільний модуль для зберігання даних надходжень
// Використовуємо файлове зберігання для синхронізації між процесами

import fs from 'fs';
import path from 'path';

export interface IncomingData {
  id: string;
  name: string;
  number: number;
  status: 'draft' | 'completed' | 'cancelled';
  comment?: string;
  parts: any[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

const DATA_FILE = path.join(process.cwd(), 'data', 'incoming.json');

// Створюємо папку data якщо не існує
const ensureDataDir = () => {
  const dataDir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
};

// Читаємо дані з файлу
const readData = (): IncomingData[] => {
  try {
    ensureDataDir();
    if (fs.existsSync(DATA_FILE)) {
      const data = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(data);
      // Конвертуємо дати з рядків назад в Date об'єкти
      return parsed.map((item: any) => ({
        ...item,
        createdAt: new Date(item.createdAt),
        updatedAt: new Date(item.updatedAt)
      }));
    }
  } catch (error) {
    // Помилка читання даних
  }
  return [];
};

// Записуємо дані в файл
const writeData = (data: IncomingData[]) => {
  try {
    ensureDataDir();
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
  } catch (error) {
    // Помилка запису даних
  }
};

export const getIncomings = (status?: string): IncomingData[] => {
  const data = readData();
  if (status) {
    return data.filter(incoming => incoming.status === status);
  }
  return data;
};

export const getIncomingById = (id: string): IncomingData | undefined => {
  const data = readData();
  const incoming = data.find(incoming => incoming.id === id);
  return incoming;
};

export const createIncoming = (data: Omit<IncomingData, 'id' | 'number' | 'createdAt' | 'updatedAt'>): IncomingData => {
  const existingData = readData();
  const newIncoming: IncomingData = {
    ...data,
    id: Date.now().toString(),
    number: existingData.length + 1,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  
  const updatedData = [...existingData, newIncoming];
  writeData(updatedData);
  
  return newIncoming;
};

export const updateIncoming = (id: string, updates: Partial<IncomingData>): IncomingData | null => {
  const data = readData();
  const index = data.findIndex(incoming => incoming.id === id);
  if (index === -1) {
    return null;
  }
  
  data[index] = {
    ...data[index],
    ...updates,
    updatedAt: new Date()
  };
  
  writeData(data);
  return data[index];
};

export const deleteIncoming = (id: string): boolean => {
  const data = readData();
  const index = data.findIndex(incoming => incoming.id === id);
  if (index === -1) {
    return false;
  }
  
  data.splice(index, 1);
  writeData(data);
  return true;
};
