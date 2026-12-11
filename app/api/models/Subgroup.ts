import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ISubgroup extends Document {
  nameUA: string; // Назва підгрупи українською
  nameRU: string; // Назва підгрупи російською
  description?: string; // Опис підгрупи
  category?: string; // Група до якої належить підгрупа (тимчасовий text cache)
  groupId?: Types.ObjectId; // ID групи з довідника groups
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
  groupId: {
    type: Schema.Types.ObjectId,
    ref: 'Group',
    index: true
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
SubgroupSchema.index({ groupId: 1 });
SubgroupSchema.index({ sequenceNumber: 1 });
// Унікальні індекси: назви мають бути унікальними в межах групи за ID
SubgroupSchema.index(
  { nameUA: 1, groupId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      nameUA: { $type: 'string', $gt: '' },
      groupId: { $exists: true }
    }
  }
);
SubgroupSchema.index(
  { nameRU: 1, groupId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      nameRU: { $type: 'string', $gt: '' },
      groupId: { $exists: true }
    }
  }
);

// У dev-режимі mongoose.models може тримати стару версію моделі без нових
// полів — тоді strict mode мовчки відкидає groupId при записі.
const existingModel = mongoose.models.Subgroup;
if (existingModel && !existingModel.schema.path('groupId')) {
  mongoose.deleteModel('Subgroup');
}

export default mongoose.models.Subgroup || mongoose.model<ISubgroup>('Subgroup', SubgroupSchema);
