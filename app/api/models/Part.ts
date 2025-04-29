import mongoose from 'mongoose';

const partSchema = new mongoose.Schema({
  itemNumber: { 
    type: String, 
    required: [true, 'Номер товару обов\'язковий'],
    unique: true,
    trim: true
  },
  name: { 
    type: String, 
    required: [true, 'Назва запчастини обов\'язкова'],
    trim: true
  },
  brand: { 
    type: String, 
    required: [true, 'Марка автомобіля обов\'язкова'],
    trim: true
  },
  model: { 
    type: String, 
    required: [true, 'Модель автомобіля обов\'язкова'],
    trim: true
  },
  body: { type: String, trim: true },
  equipment: { type: String, trim: true },
  engine: { type: String, trim: true },
  year: { type: String, trim: true },
  position: { type: String, trim: true },
  side: { type: String, trim: true },
  donorNumber: { type: String, trim: true },
  price: { 
    type: Number, 
    required: [true, 'Ціна обов\'язкова'],
    min: [0, 'Ціна не може бути від\'ємною']
  },
  supply: { type: String, trim: true },
  color: { type: String, trim: true },
  manufacturer: { type: String, trim: true },
  manufacturerNumber: { 
    type: String,
    trim: true,
    set: function(value: string) {
      return value ? normalizeValue(value) : value;
    }
  },
  crossNumbers: [{ 
    type: String,
    trim: true
  }],
  normalizedCrossNumbers: [{ 
    type: String,
    trim: true
  }],
  comment: { type: String, trim: true },
  note: { type: String, trim: true },
  condition: { type: String, trim: true },
  marking: { type: String, trim: true },
  section: { type: String, trim: true },
  textBlock: { type: String, trim: true },
  images: [{ 
    type: String,
    trim: true
  }],
  availability: {
    free: { 
      type: Number, 
      default: 0,
      min: [0, 'Кількість не може бути від\'ємною']
    },
    reserved: { 
      type: Number, 
      default: 0,
      min: [0, 'Кількість не може бути від\'ємною']
    },
    expected: { 
      type: Number, 
      default: 0,
      min: [0, 'Кількість не може бути від\'ємною']
    }
  },
  createdAt: { 
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Створюємо індекси для пошуку
partSchema.index({ itemNumber: 1 }, { unique: true });
partSchema.index({ name: 'text', brand: 'text', model: 'text' });
partSchema.index({ brand: 1, model: 1 });
partSchema.index({ year: 1 });
partSchema.index({ manufacturerNumber: 1 });
partSchema.index({ crossNumbers: 1 });
partSchema.index({ normalizedCrossNumbers: 1 });
partSchema.index({ donorNumber: 1 });
partSchema.index({ condition: 1 });
partSchema.index({ supply: 1 });
partSchema.index({ price: 1 });

// Функція для нормалізації значення
function normalizeValue(value: string): string {
  if (!value) return value;
  return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

// Пре-процесор для автоматичної нормалізації
partSchema.pre('save', function(next) {
  // Нормалізація crossNumbers
  if (this.isModified('crossNumbers')) {
    this.normalizedCrossNumbers = this.crossNumbers
      .filter(Boolean)
      .map(normalizeValue);
  }
  
  // Нормалізація manufacturerNumber
  if (this.isModified('manufacturerNumber') && this.manufacturerNumber) {
    this.manufacturerNumber = normalizeValue(this.manufacturerNumber);
  }
  
  // Нормалізація itemNumber
  if (this.isModified('itemNumber') && this.itemNumber) {
    this.itemNumber = this.itemNumber.trim().toUpperCase();
  }
  
  next();
});

// Віртуальне поле для повного опису позиції
partSchema.virtual('fullPosition').get(function() {
  return [this.position, this.side].filter(Boolean).join(' ');
});

// Віртуальне поле для повного опису автомобіля
partSchema.virtual('fullCar').get(function() {
  return [this.brand, this.model, this.year, this.body]
    .filter(Boolean)
    .join(' ');
});

// Перевіряємо чи модель вже існує
const Part = mongoose.models.Part || mongoose.model('Part', partSchema);

export default Part; 
