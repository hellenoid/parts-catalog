import mongoose, { Schema, Document } from 'mongoose';

export interface IBrandModel extends Document {
  name: string; // Назва марки/моделі
  type: 'brand' | 'model'; // Тип: марка або модель
  parentId?: string; // ID батьківської марки (для моделей)
  description?: string; // Опис
  isActive: boolean; // Чи активна
  sequenceNumber: number; // Порядковий номер для сортування
  
  // Метадані
  createdBy?: string; // ID користувача, який вніс запис
  createdByName?: string; // Ім'я користувача, який вніс запис
  createdAt: Date;
  updatedAt: Date;
}

const BrandModelSchema = new Schema<IBrandModel>({
  name: {
    type: String,
    required: true,
    trim: true
  },
  type: {
    type: String,
    enum: ['brand', 'model'],
    required: true
  },
  parentId: {
    type: String,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  sequenceNumber: {
    type: Number,
    required: true,
    default: 0
  }
,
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

// Унікальний індекс для назви в межах типу та батьківського елемента
BrandModelSchema.index({ name: 1, type: 1, parentId: 1 }, { unique: true });

// Індекси для пошуку
BrandModelSchema.index({ type: 1, isActive: 1, sequenceNumber: 1 });
BrandModelSchema.index({ parentId: 1, isActive: 1, sequenceNumber: 1 });

export default mongoose.models.BrandModel || mongoose.model<IBrandModel>('BrandModel', BrandModelSchema);
