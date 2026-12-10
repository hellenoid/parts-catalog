import mongoose, { Schema, Document } from 'mongoose';

export interface IPartComponent extends Document {
  nameUA: string; // Назва запчастини (деталі) українською
  nameRU: string; // Назва запчастини (деталі) російською
  description?: string; // Опис
  descriptionHTML?: string; // Опис HTML
  group: string; // Група (nameUA з довідника груп)
  subgroup: string; // Підгрупа (nameUA з довідника підгруп)
  sequenceNumber: number; // Порядковий номер для сортування
  orderNumber?: number; // Альтернативний порядковий номер
  createdBy?: string; // ID користувача, який вніс запис
  createdByName?: string; // Ім'я користувача, який вніс запис
  createdAt: Date;
  updatedAt: Date;
}

const PartComponentSchema = new Schema<IPartComponent>({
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
  group: {
    type: String,
    required: true,
    trim: true
  },
  subgroup: {
    type: String,
    required: true,
    trim: true
  },
  sequenceNumber: {
    type: Number,
    default: 0
  },
  orderNumber: {
    type: Number,
    default: 0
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
  timestamps: true,
  collection: 'partcomponents' // Вказуємо явно назву колекції
});

// Індекси для пошуку
PartComponentSchema.index({ nameUA: 'text', nameRU: 'text' });
PartComponentSchema.index({ group: 1 });
PartComponentSchema.index({ subgroup: 1 });
PartComponentSchema.index({ group: 1, subgroup: 1 });
PartComponentSchema.index({ sequenceNumber: 1 });
// Унікальні індекси: назви мають бути унікальними в межах підгрупи
PartComponentSchema.index({ nameUA: 1, subgroup: 1 }, { unique: true, sparse: true });
PartComponentSchema.index({ nameRU: 1, subgroup: 1 }, { unique: true, sparse: true });

export default mongoose.models.PartComponent || mongoose.model<IPartComponent>('PartComponent', PartComponentSchema);
