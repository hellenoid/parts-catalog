import mongoose, { Document, Schema } from 'mongoose';

export interface IExpense extends Document {
  carId: string;
  date: Date;
  amount: number;
  currency: string;
  amountInUSD: number;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const expenseSchema: Schema = new Schema({
  carId: {
    type: String,
    required: [true, 'ID автомобіля обов\'язковий'],
    trim: true
  },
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
    default: 'USD'
  },
  amountInUSD: {
    type: Number,
    required: [true, 'Сума в USD обов\'язкова'],
    min: [0, 'Сума в USD не може бути від\'ємною']
  },
  description: {
    type: String,
    trim: true,
    maxLength: [500, 'Опис не може бути довшим ніж 500 символів']
  }
}, {
  timestamps: true
});

// Індекси для швидкого пошуку
expenseSchema.index({ carId: 1, date: -1 });
expenseSchema.index({ createdAt: -1 });

const Expense = mongoose.models.Expense || mongoose.model<IExpense>('Expense', expenseSchema, 'expenses');

export default Expense;
