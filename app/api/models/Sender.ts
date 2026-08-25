import mongoose, { Document, Schema } from 'mongoose';

export interface ISender extends Document {
  name: string;
  apiKey: string;
  phoneNumber?: string; // Номер телефону для TrackingDocument API
  documentNumbers?: string[]; // Список ЕН номерів для синхронізації
  excludedDocumentNumbers?: string[]; // Список ЕН номерів, виключених з синхронізації (наприклад, "Номер не знайдено")
  isActive: boolean;
  syncIntervalMinutes?: number; // Інтервал автоматичної синхронізації в хвилинах (за замовчуванням 30)
  lastSyncAt?: Date;
  useAutoFetch?: boolean; // Використовувати автоматичне отримання відправок через getDocumentList
  autoFetchDays?: number; // Кількість днів для автоматичного отримання відправок (за замовчуванням 7)
  createdAt: Date;
  updatedAt: Date;
}

const senderSchema: Schema = new Schema({
  name: {
    type: String,
    required: [true, 'Назва відправника обов\'язкова'],
    trim: true
  },
  apiKey: {
    type: String,
    required: [true, 'API ключ обов\'язковий'],
    trim: true
  },
  phoneNumber: {
    type: String,
    trim: true
  },
  documentNumbers: [{
    type: String,
    trim: true
  }],
  excludedDocumentNumbers: [{
    type: String,
    trim: true
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  syncIntervalMinutes: {
    type: Number,
    default: 30, // За замовчуванням 30 хвилин
    min: 1, // Мінімум 1 хвилина
    max: 1440 // Максимум 24 години (1440 хвилин)
  },
  lastSyncAt: {
    type: Date,
    default: null
  },
  useAutoFetch: {
    type: Boolean,
    default: false // За замовчуванням вимкнено
  },
  autoFetchDays: {
    type: Number,
    default: 7, // За замовчуванням 7 днів
    min: 1, // Мінімум 1 день
    max: 365 // Максимум 365 днів
  }
}, { 
  timestamps: true 
});

// Індекс для пошуку
senderSchema.index({ name: 1 });
senderSchema.index({ isActive: 1 });

const Sender = mongoose.models.Sender || mongoose.model<ISender>('Sender', senderSchema);

export default Sender;

