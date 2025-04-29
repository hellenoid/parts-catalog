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