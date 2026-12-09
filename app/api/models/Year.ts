import mongoose, { Schema, Document } from 'mongoose';

export interface IYear extends Document {
  name: string; // Назва року (наприклад: "2020", "2021-2023")
  description?: string; // Опис
  isActive: boolean; // Чи активний
  sequenceNumber: number; // Порядковий номер для сортування
  
  // Метадані
  createdBy?: string; // ID користувача, який вніс запис
  createdByName?: string; // Ім'я користувача, який вніс запис
  createdAt: Date;
  updatedAt: Date;
}

const YearSchema = new Schema<IYear>({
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

// Унікальний індекс для назви
YearSchema.index({ name: 1 }, { unique: true });

// Індекси для пошуку
YearSchema.index({ isActive: 1, sequenceNumber: 1 });

export default mongoose.models.Year || mongoose.model<IYear>('Year', YearSchema);
