import mongoose, { Schema, Document } from 'mongoose';

export interface ICategory extends Document {
  nameUA: string; // Назва групи українською
  nameRU: string; // Назва групи російською
  description?: string; // Опис групи
  descriptionHTML?: string; // Опис HTML групи
  sequenceNumber: number; // Порядковий номер для сортування
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema = new Schema<ICategory>({
  nameUA: {
    type: String,
    required: true,
    trim: true
  },
  nameRU: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  descriptionHTML: {
    type: String,
    trim: true
  },
  sequenceNumber: {
    type: Number,
    required: true,
    default: 0
  }
}, {
  timestamps: true,
  collection: 'categories' // Вказуємо явно назву колекції
});

// Індекси для пошуку
CategorySchema.index({ nameUA: 'text', nameRU: 'text' });
// Унікальний індекс для комбінації обох полів
CategorySchema.index({ nameUA: 1, nameRU: 1 }, { unique: true });

export default mongoose.models.Category || mongoose.model<ICategory>('Category', CategorySchema);
