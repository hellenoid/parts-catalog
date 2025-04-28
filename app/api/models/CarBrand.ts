import mongoose from 'mongoose';

const CarBrandSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Назва марки обов\'язкова'],
    unique: true,
  },
  models: {
    type: [String],
    required: true
  }
}, {
  timestamps: true
});

export default mongoose.models.CarBrand || mongoose.model('CarBrand', CarBrandSchema); 