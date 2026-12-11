import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPartComponent extends Document {
  nameUA: string; // Назва запчастини (деталі) українською
  nameRU: string; // Назва запчастини (деталі) російською
  description?: string; // Опис
  descriptionHTML?: string; // Опис HTML
  group: string; // Група (nameUA з довідника груп, тимчасовий text cache)
  subgroup: string; // Підгрупа (nameUA з довідника підгруп, тимчасовий text cache)
  groupId?: Types.ObjectId; // ID групи з довідника groups
  subgroupId?: Types.ObjectId; // ID підгрупи з довідника subgroups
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
PartComponentSchema.index({ groupId: 1 });
PartComponentSchema.index({ subgroupId: 1 });
PartComponentSchema.index({ group: 1, subgroup: 1 });
PartComponentSchema.index({ sequenceNumber: 1 });
// Унікальні індекси: назви мають бути унікальними в межах підгрупи за ID
PartComponentSchema.index(
  { nameUA: 1, subgroupId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      nameUA: { $type: 'string', $gt: '' },
      subgroupId: { $exists: true }
    }
  }
);
PartComponentSchema.index(
  { nameRU: 1, subgroupId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      nameRU: { $type: 'string', $gt: '' },
      subgroupId: { $exists: true }
    }
  }
);

// У dev-режимі mongoose.models може тримати стару версію моделі без нових
// полів — тоді strict mode мовчки відкидає groupId/subgroupId при записі.
const existingModel = mongoose.models.PartComponent;
if (existingModel && !existingModel.schema.path('groupId')) {
  mongoose.deleteModel('PartComponent');
}

export default mongoose.models.PartComponent || mongoose.model<IPartComponent>('PartComponent', PartComponentSchema);
