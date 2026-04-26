import mongoose, { Document, Schema } from 'mongoose';

export interface IAdvertisingExpense extends Document {
  year: number;
  month: number;
  users: Array<{
    userId: string;
    userName: string;
    expenses: Array<{
      date: Date;
      amount: number;
      currency: string;
      originalCurrency: string;
      exchangeRate?: number;
      description: string;
    }>;
    spentAmount: number;
    isActive?: boolean;
  }>;
  totalSpent: number;
  createdAt: Date;
  updatedAt: Date;
}

const advertisingExpenseSchema: Schema = new Schema({
  year: {
    type: Number,
    required: [true, 'Рік є обов\'язковим полем']
  },
  month: {
    type: Number,
    required: [true, 'Місяць є обов\'язковим полем'],
    min: [1, 'Місяць повинен бути від 1 до 12'],
    max: [12, 'Місяць повинен бути від 1 до 12']
  },
  users: [{
    userId: {
      type: String,
      required: [true, 'ID користувача обов\'язковий']
    },
    userName: {
      type: String,
      required: [true, 'Ім\'я користувача обов\'язкове'],
      trim: true
    },
    expenses: [{
      date: {
        type: Date,
        required: [true, 'Дата витрати обов\'язкова']
      },
      amount: {
        type: Number,
        required: [true, 'Сума витрати обов\'язкова'],
        min: [0, 'Сума не може бути від\'ємною']
      },
      currency: {
        type: String,
        required: [true, 'Валюта обов\'язкова'],
        enum: ['USD', 'EUR', 'UAH'],
        default: 'UAH'
      },
      originalCurrency: {
        type: String,
        required: [true, 'Оригінальна валюта обов\'язкова'],
        enum: ['USD', 'EUR', 'UAH'],
        default: 'UAH'
      },
      exchangeRate: {
        type: Number,
        min: [0, 'Курс обміну не може бути від\'ємним']
      },
      description: {
        type: String,
        required: [true, 'Опис витрати обов\'язковий'],
        trim: true,
        maxLength: [500, 'Опис не може бути довшим ніж 500 символів']
      }
    }],
    spentAmount: {
      type: Number,
      min: [0, 'Витрачена сума не може бути від\'ємною'],
      default: 0
    },
    isActive: {
      type: Boolean,
      default: true
    }
  }],
  totalSpent: {
    type: Number,
    min: [0, 'Загальні витрати не можуть бути від\'ємними'],
    default: 0
  }
}, {
  timestamps: true
});

// Унікальний індекс для року та місяця
advertisingExpenseSchema.index({ year: 1, month: 1 }, { unique: true });
advertisingExpenseSchema.index({ createdAt: -1 });

const AdvertisingExpense = mongoose.models.AdvertisingExpense || mongoose.model<IAdvertisingExpense>('AdvertisingExpense', advertisingExpenseSchema, 'advertisingExpenses');

export default AdvertisingExpense;
