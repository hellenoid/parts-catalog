import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPartNameDirectory extends Document {
  // Основні назви
  nameUA: string; // Назва UA
  alternativeNameUA: string; // Альтернативна назва UA
  nameRU: string; // Назва RU
  alternativeNameRU: string; // Альтернативна назва RU
  
  // Класифікація
  category: string; // Категорія (підгрупа, тимчасовий text cache)
  group: string; // Група (тимчасовий text cache)
  component: string; // Запчастина (третій рівень класифікації, тимчасовий text cache)
  groupId?: Types.ObjectId; // ID групи з довідника groups
  subgroupId?: Types.ObjectId; // ID підгрупи з довідника subgroups
  componentId?: Types.ObjectId; // ID запчастини з довідника partcomponents
  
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
PartNameDirectorySchema.index({ groupId: 1 });
PartNameDirectorySchema.index({ subgroupId: 1 });
PartNameDirectorySchema.index({ componentId: 1 });
// Назви мають бути унікальними в межах батьківської запчастини за ID
PartNameDirectorySchema.index(
  { nameUA: 1, componentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      nameUA: { $type: 'string', $gt: '' },
      componentId: { $exists: true }
    }
  }
);
PartNameDirectorySchema.index(
  { nameRU: 1, componentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      nameRU: { $type: 'string', $gt: '' },
      componentId: { $exists: true }
    }
  }
);

// Якщо в dev-режимі в mongoose.models залишилась стара версія моделі
// без нових полів (напр. component), перереєстровуємо її зі свіжою схемою
const existingModel = mongoose.models.PartNameDirectory;
if (existingModel && !existingModel.schema.path('component')) {
  mongoose.deleteModel('PartNameDirectory');
}

export default mongoose.models.PartNameDirectory || mongoose.model<IPartNameDirectory>('PartNameDirectory', PartNameDirectorySchema);
