export interface Part {
  itemNumber: string;
  name: string;
  brand: string;
  model: string;
  year: string;
  price: number;
  quantity: number;
  description?: string;
  category?: string;
  subcategory?: string;
  condition?: string;
  images?: string[];
  manufacturer?: string;
  origin?: string;
  weight?: number;
  dimensions?: string;
  compatibility?: string[];
  notes?: string;
  lastUpdated?: Date;
  createdAt?: Date;
}

export * from './car';

export interface CarBrand {
  name: string;
  models?: string[];
  country?: string;
  founded?: number;
  logo?: string;
}

export interface ApiError extends Error {
  status?: number;
  code?: string;
}

export interface UserPermissions {
  catalog?: boolean;
  catalogEdit?: boolean;
  carsDonors?: boolean;
  carsRestored?: boolean;
  createRestored?: boolean;
  admin?: boolean;
  users?: boolean;
  reports?: boolean;
  settings?: boolean;
  tools?: boolean;
  toolsAccess?: Record<string, boolean> | null;
  profile?: boolean;
  manageRoles?: boolean;
  telegram?: boolean;
  incoming?: boolean;
  incomingEdit?: boolean;
  shipments?: boolean;
  shipmentsView?: boolean;
  shipmentsEdit?: boolean;
  sales?: boolean;
  salesView?: boolean;
  salesEdit?: boolean;
}

export interface Incoming {
  id: string;
  name: string;
  number: number;
  status: 'draft' | 'completed' | 'cancelled';
  comment?: string;
  parts: IncomingPart[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

export interface IncomingPart {
  id: string;
  partNumber: string; // Номер запчастини (OE)
  name: string; // Назва (автоматично з OE)
  catalogNumber?: string; // Каталожний номер (автоматично з OE)
  crossNumbers?: string[]; // Крос-номери (автоматично з OE)
  mountingSide?: string; // Сторона монтажу (автоматично з OE)
  engineCode?: string; // Код двигуна (автоматично з OE)
  gearboxCode?: string; // Код коробки передач (автоматично з OE)
  category?: string; // Категорія (автоматично з OE)
  subgroup?: string; // Підгрупа (автоматично з OE)
  group?: string; // Група (автоматично з OE)
  paintCode?: string; // Код фарби (ручне заповнення)
  donorNumber?: string; // Номер донора (для обліку)
  condition?: 'used' | 'new'; // Стан запчастини (Б/В або Нова)
  conditionAssessment?: string; // Оцінка стану (значення з довідника conditionAssessments)
  quantity: number;
  price?: number;
  description?: string;
  images?: string[];
  notes?: string;
  createdAt: Date;
}

export interface OEPartData {
  partNumber: string;
  name: string;
  catalogNumber?: string;
  crossNumbers?: string[];
  mountingSide?: string;
  engineCode?: string;
  gearboxCode?: string;
  category?: string;
  subgroup?: string;
  group?: string;
} 