import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPartReference extends Document {
  // Основні поля
  partNumber: string; // Номер на запчастині
  crossNumbers: string[]; // Крос-номери
  catalogNumber: string; // Каталожний номер
  
  // Назви
  nameUA: string; // Назва UA
  alternativeNameUA: string; // Альтернативна назва UA
  nameRU: string; // Назва RU
  alternativeNameRU: string; // Альтернативна назва RU
  
  // Зв'язок з довідником найменувань
  partNameId?: Types.ObjectId; // ID запису в partnamedirectories
  groupId?: Types.ObjectId; // ID групи
  subgroupId?: Types.ObjectId; // ID підгрупи
  componentId?: Types.ObjectId; // ID запчастини

  // Автоматично заповнювані з довідника найменувань (тимчасовий text cache)
  category: string; // Категорія (підгрупа)
  group: string; // Група
  component: string; // Запчастина (третій рівень класифікації)
  
  // Опис
  descriptionHTMLUA: string; // Опис HTML UA
  descriptionHTMLRU: string; // Опис HTML RU
  
  // Марка та модель (через довідник)
  brand: string; // Марка
  carModel: string; // Модель
  year: string; // Рік
  brandModel: string; // Марка та модель (об'єднане поле)
  siteSection: string; // Розділи сайту
  
  // Додаткові поля
  brandSection: string; // Бренд/Розділ
  mountingSide: string; // Сторона монтажу
  engineCode: string; // Код двигуна
  transmissionCode: string; // Код КП
  additionalInfoUA: string; // Додаткова інформація UA
  additionalInfoRU: string; // Додаткова інформація RU
  
  // Сумісні автомобілі
  compatibleCars: string; // Сумісні автомобілі у текстовому форматі
  
  // Зображення
  images: Array<{
    url: string;
    publicId: string;
    width: number;
    height: number;
    size: number;
    format?: string;
    isMain?: boolean; // Головне зображення
  }>;
  
  // Метадані
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string; // ID користувача, який вніс запис
  createdByName?: string; // Ім'я користувача, який вніс запис
  isCopy?: boolean; // Запис створено копіюванням з іншої запчастини
  copiedFromPartNumber?: string; // Основний номер запчастини, з якої скопійовано запис
}

const PartReferenceSchema = new Schema<IPartReference>({
  partNumber: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  crossNumbers: [{
    type: String,
    trim: true
  }],
  catalogNumber: {
    type: String,
    trim: true
  },
  nameUA: {
    type: String,
    trim: true
  },
  alternativeNameUA: {
    type: String,
    trim: true
  },
  nameRU: {
    type: String,
    trim: true
  },
  alternativeNameRU: {
    type: String,
    trim: true
  },
  partNameId: {
    type: Schema.Types.ObjectId,
    ref: 'PartNameDirectory',
    index: true
  },
  groupId: {
    type: Schema.Types.ObjectId,
    ref: 'Group',
    index: true
  },
  subgroupId: {
    type: Schema.Types.ObjectId,
    ref: 'Subgroup',
    index: true
  },
  componentId: {
    type: Schema.Types.ObjectId,
    ref: 'PartComponent',
    index: true
  },
  category: {
    type: String,
    trim: true,
    index: true
  },
  group: {
    type: String,
    trim: true,
    index: true
  },
  component: {
    type: String,
    trim: true,
    index: true
  },
  descriptionHTMLUA: {
    type: String,
    trim: true
  },
  descriptionHTMLRU: {
    type: String,
    trim: true
  },
  brand: {
    type: String,
    trim: true
  },
  carModel: {
    type: String,
    trim: true
  },
  year: {
    type: String,
    trim: true
  },
  brandModel: {
    type: String,
    trim: true,
    index: true
  },
  siteSection: {
    type: String,
    trim: true,
    index: true
  },
  brandSection: {
    type: String,
    trim: true
  },
  mountingSide: {
    type: String,
    trim: true
  },
  engineCode: {
    type: String,
    trim: true
  },
  transmissionCode: {
    type: String,
    trim: true
  },
  additionalInfoUA: {
    type: String,
    trim: true
  },
  additionalInfoRU: {
    type: String,
    trim: true
  },
  compatibleCars: {
    type: String,
    trim: true
  },
  images: [{
    url: {
      type: String,
      required: true
    },
    publicId: {
      type: String,
      required: true
    },
    width: {
      type: Number,
      required: true
    },
    height: {
      type: Number,
      required: true
    },
    size: {
      type: Number,
      required: true
    },
    format: {
      type: String
    },
    isMain: {
      type: Boolean,
      default: false
    }
  }],
  createdBy: {
    type: String,
    trim: true
  },
  createdByName: {
    type: String,
    trim: true
  },
  isCopy: {
    type: Boolean,
    default: false
  },
  copiedFromPartNumber: {
    type: String,
    trim: true
  }
}, {
  timestamps: true,
  strict: false // Дозволяємо динамічні поля для сумісності
});

// Індекси для пошуку
PartReferenceSchema.index({ partNumber: 1, catalogNumber: 1 });
PartReferenceSchema.index({ partNameId: 1 });
PartReferenceSchema.index({ groupId: 1, subgroupId: 1, componentId: 1 });
PartReferenceSchema.index({ nameUA: 'text', nameRU: 'text' });
PartReferenceSchema.index({ brand: 1, carModel: 1, year: 1 });
PartReferenceSchema.index({ compatibleCars: 'text' }); // Індекс для пошуку по сумісних автомобілях

// У dev-режимі mongoose.models може тримати стару версію моделі без нових
// полів — тоді strict mode мовчки відкидає ID-зв'язки при записі.
const existingModel = mongoose.models.PartReference;
if (existingModel && !existingModel.schema.path('partNameId')) {
  mongoose.deleteModel('PartReference');
}

export default mongoose.models.PartReference || mongoose.model<IPartReference>('PartReference', PartReferenceSchema);
