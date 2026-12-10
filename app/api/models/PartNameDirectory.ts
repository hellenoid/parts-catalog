import mongoose, { Schema, Document } from 'mongoose';

export interface IPartNameDirectory extends Document {
  // Основні назви
  nameUA: string; // Назва UA
  alternativeNameUA: string; // Альтернативна назва UA
  nameRU: string; // Назва RU
  alternativeNameRU: string; // Альтернативна назва RU
  
  // Класифікація
  category: string; // Категорія (підгрупа)
  group: string; // Група
  component: string; // Запчастина (третій рівень класифікації)
  
  // Технічні характеристики
  mountingSide: string; // Сторона монтажу
  
  // Метадані
  createdBy?: string; // ID користувача, який вніс запис
  createdByName?: string; // Ім'я користувача, який вніс запис
  createdAt: Date;
  updatedAt: Date;
}

const PartNameDirectorySchema = new Schema<IPartNameDirectory>({
  nameUA: {
    type: String,
    required: true,
    trim: true,
    unique: true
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
  category: {
    type: String,
    required: true,
    trim: true
  },
  group: {
    type: String,
    required: true,
    trim: true
  },
  component: {
    type: String,
    trim: true
  },
  mountingSide: {
    type: String,
    trim: true
  },
  createdBy: {
    type: String,
    trim: true
  },
  createdByName: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

// Індекси для пошуку
PartNameDirectorySchema.index({ nameUA: 'text', nameRU: 'text' });
PartNameDirectorySchema.index({ category: 1, group: 1 });

// Якщо в dev-режимі в mongoose.models залишилась стара версія моделі
// без нових полів (напр. component), перереєстровуємо її зі свіжою схемою
const existingModel = mongoose.models.PartNameDirectory;
if (existingModel && !existingModel.schema.path('component')) {
  mongoose.deleteModel('PartNameDirectory');
}

export default mongoose.models.PartNameDirectory || mongoose.model<IPartNameDirectory>('PartNameDirectory', PartNameDirectorySchema);
