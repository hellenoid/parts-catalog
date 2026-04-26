import mongoose, { Schema, Document } from 'mongoose';

export interface ICurrencyRate extends Document {
  date: Date; // Дата курсу
  currency: string; // Валюта: USD, EUR, EUR/USD
  buyRate: number; // Курс купівлі
  sellRate: number; // Курс продажу
  createdAt: Date;
  updatedAt: Date;
}

const CurrencyRateSchema = new Schema<ICurrencyRate>({
  date: {
    type: Date,
    required: true
  },
  currency: {
    type: String,
    required: true,
    enum: ['USD', 'EUR', 'EUR/USD']
  },
  buyRate: {
    type: Number,
    required: true,
    min: 0
  },
  sellRate: {
    type: Number,
    required: true,
    min: 0
  }
}, {
  timestamps: true
});

// Індекс для унікальності комбінації дати та валюти
CurrencyRateSchema.index({ date: 1, currency: 1 }, { unique: true });

export default mongoose.models.CurrencyRate || mongoose.model<ICurrencyRate>('CurrencyRate', CurrencyRateSchema);

