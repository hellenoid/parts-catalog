import mongoose, { Schema, Document } from 'mongoose';

export interface ISiteSection extends Document {
  name: string; // Назва розділу сайту
  description?: string; // Опис
  isActive: boolean; // Чи активний
  sequenceNumber: number; // Порядковий номер для сортування
  cars?: string; // Перелік автомобілів (наприклад: "Audi A3 2014; Audi A3 2015; Audi A3 2016")
  
  // Метадані
  createdAt: Date;
  updatedAt: Date;
}

const SiteSectionSchema = new Schema<ISiteSection>({
  name: {
    type: String,
    required: true,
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
  },
  cars: {
    type: String,
    trim: true,
    default: ''
  }
}, {
  timestamps: true
});

// Унікальний індекс для назви
SiteSectionSchema.index({ name: 1 }, { unique: true });

// Індекси для пошуку
SiteSectionSchema.index({ isActive: 1, sequenceNumber: 1 });

// Видаляємо стару модель з кешу, якщо вона існує
if (mongoose.models.SiteSection) {
  delete mongoose.models.SiteSection;
}

export default mongoose.model<ISiteSection>('SiteSection', SiteSectionSchema);
