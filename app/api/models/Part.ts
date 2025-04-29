import mongoose from 'mongoose';

const partSchema = new mongoose.Schema({
  itemNumber: { type: String, required: true },
  name: { type: String, required: true },
  brand: { type: String, required: true },
  model: { type: String, required: true },
  body: String,
  equipment: String,
  engine: String,
  year: String,
  position: String,
  side: String,
  donorNumber: String,
  price: { type: Number, required: true },
  supply: String,
  color: String,
  manufacturer: String,
  manufacturerNumber: String,
  crossNumbers: [String],
  normalizedCrossNumbers: [String],
  comment: String,
  note: String,
  condition: String,
  marking: String,
  section: String,
  textBlock: String,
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
partSchema.index({ itemNumber: 1 });
partSchema.index({ name: 'text', brand: 'text', model: 'text' });
partSchema.index({ brand: 1, model: 1 });
partSchema.index({ year: 1 });
partSchema.index({ manufacturerNumber: 1 });

// Функція для нормалізації значення
function normalizeValue(value: string): string {
  return value.replace(/-/g, '').toUpperCase();
}

// Пре-процесор для автоматичної нормалізації crossNumbers
partSchema.pre('save', function(next) {
  if (this.crossNumbers) {
    this.normalizedCrossNumbers = this.crossNumbers.map(normalizeValue);
  }
  if (this.isModified('manufacturerNumber') && this.manufacturerNumber) {
    this.manufacturerNumber = normalizeValue(this.manufacturerNumber);
  }
  next();
});

// Перевіряємо чи модель вже існує
const Part = mongoose.models.Part || mongoose.model('Part', partSchema);

export default Part; 