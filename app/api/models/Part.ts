import mongoose from 'mongoose';

const partSchema = new mongoose.Schema({
  partNumber: String,
  name: { 
    type: String, 
    required: true 
  },
  brand: { 
    type: String, 
    required: true 
  },
  model: { 
    type: String, 
    required: true 
  },
  body: String,
  equipment: String,
  engine: String,
  year: String,
  position: {
    frontRear: String,
    leftRight: String
  },
  donorNumber: String,
  price: { 
    type: Number, 
    default: 0 
  },
  delivery: String,
  color: String,
  manufacturer: String,
  manufacturerNumber: String,
  crossNumbers: [String],
  comment: String,
  note: String,
  condition: String,
  marking: String,
  images: [String],
  availability: {
    free: { type: Number, default: 0 },
    reserved: { type: Number, default: 0 },
    expected: { type: Number, default: 0 }
  },
  createdAt: Date
}, {
  timestamps: true
});

// Створюємо індекси для пошуку
partSchema.index({ 
  name: 'text', 
  brand: 'text', 
  model: 'text', 
  manufacturerNumber: 'text', 
  crossNumbers: 'text'
});

const Part = mongoose.models.Part || mongoose.model('Part', partSchema);

export default Part; 