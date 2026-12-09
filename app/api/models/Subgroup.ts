import mongoose, { Schema, Document } from 'mongoose';

export interface ISubgroup extends Document {
  nameUA: string; // Назва підгрупи українською
  nameRU: string; // Назва підгрупи російською
  description?: string; // Опис підгрупи
  category?: string; // Група до якої належить підгрупа
  sequenceNumber?: number; // Порядковий номер для сортування
  orderNumber?: number; // Альтернативний порядковий номер
  createdBy?: string; // ID користувача, який вніс запис
  createdByName?: string; // Ім'я користувача, який вніс запис
  createdAt: Date;
  updatedAt: Date;
}

const SubgroupSchema = new Schema<ISubgroup>({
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
  category: {
    type: String,
    trim: true
  },
  sequenceNumber: {
    type: Number,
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
  collection: 'subgroups' // Вказуємо явно назву колекції
});

// Індекси для пошуку
SubgroupSchema.index({ nameUA: 'text', nameRU: 'text' });
SubgroupSchema.index({ category: 1 });
SubgroupSchema.index({ sequenceNumber: 1 });
// Унікальні індекси: назви мають бути унікальними в межах групи
SubgroupSchema.index({ nameUA: 1, category: 1 }, { unique: true, sparse: true });
SubgroupSchema.index({ nameRU: 1, category: 1 }, { unique: true, sparse: true });

export default mongoose.models.Subgroup || mongoose.model<ISubgroup>('Subgroup', SubgroupSchema);
