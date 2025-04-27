import mongoose from 'mongoose';

const CarBrandSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Назва марки обов\'язкова'],
    unique: true,
  },
  models: [{
    name: {
      type: String,
      required: [true, 'Назва моделі обов\'язкова'],
    },
    years: {
      from: Number,
      to: Number,
    }
  }],
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.models.CarBrand || mongoose.model('CarBrand', CarBrandSchema); 