import mongoose, { Schema, Document } from 'mongoose';

export interface IGroup extends Document {
  nameUA: string; // Назва групи українською
  nameRU: string; // Назва групи російською
  description?: string; // Опис групи
  descriptionHTML?: string; // Опис HTML групи
  sequenceNumber: number; // Порядковий номер для сортування
  orderNumber?: number; // Альтернативний порядковий номер
  createdBy?: string; // ID користувача, який вніс запис
  createdByName?: string; // Ім'я користувача, який вніс запис
  createdAt: Date;
  updatedAt: Date;
}

const GroupSchema = new Schema<IGroup>({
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
  },
  orderNumber: {
    type: Number,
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
  timestamps: true,
  collection: 'groups' // Вказуємо явно назву колекції
});

// Індекси для пошуку
GroupSchema.index({ nameUA: 'text', nameRU: 'text' });
GroupSchema.index({ sequenceNumber: 1 });
// Назви групи мають бути унікальними глобально
GroupSchema.index({ nameUA: 1 }, { unique: true });
GroupSchema.index({ nameRU: 1 }, { unique: true });

export default mongoose.models.Group || mongoose.model<IGroup>('Group', GroupSchema);
