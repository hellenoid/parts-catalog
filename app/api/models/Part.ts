import mongoose from 'mongoose';

const PartSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Назва запчастини обов\'язкова'],
  },
  brand: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CarBrand',
    required: [true, 'Марка авто обов\'язкова'],
  },
  model: {
    type: String,
    required: [true, 'Модель авто обов\'язкова'],
  },
  year: {
    type: Number,
    required: [true, 'Рік випуску обов\'язковий'],
  },
  engine: {
    type: String,
    required: [true, 'Тип двигуна обов\'язковий'],
  },
  partNumber: {
    type: String,
    required: [true, 'Номер запчастини обов\'язковий'],
    unique: true,
  },
  price: {
    type: Number,
    required: [true, 'Ціна обов\'язкова'],
  },
  stock: {
    type: Number,
    default: 0,
  },
  manufacturer: {
    type: String,
    required: [true, 'Виробник обов\'язковий'],
  },
  crossNumber: {
    type: String,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.models.Part || mongoose.model('Part', PartSchema); 