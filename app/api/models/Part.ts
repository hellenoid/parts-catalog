import mongoose from 'mongoose';

const partSchema = new mongoose.Schema({
  itemNumber: {
    type: String,
    required: [true, 'Номер товару обов\'язковий'],
    unique: true,
    trim: true
  },
  itemNumberNumeric: {
    type: Number,
    default: 0
  },
  name: { 
    type: String, 
    required: [true, 'Назва запчастини обов\'язкова'],
    trim: true
  },
  nameUa: {
    type: String,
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
    trim: true
  },
  crossNumbers: [{ 
    type: String,
    trim: true
  }],
  normalizedCrossNumbers: [{ 
    type: String,
    trim: true
  }],
  normalizedManufacturerNumber: { 
    type: String,
    trim: true
  },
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
// itemNumber індекс не потрібен - він вже створюється через unique: true в схемі
partSchema.index({ name: 'text', brand: 'text', model: 'text' });
partSchema.index({ brand: 1, model: 1 });
partSchema.index({ year: 1 });
partSchema.index({ manufacturerNumber: 1 });
partSchema.index({ normalizedManufacturerNumber: 1 });
partSchema.index({ crossNumbers: 1 });
partSchema.index({ normalizedCrossNumbers: 1 });
partSchema.index({ donorNumber: 1 });
partSchema.index({ condition: 1 });
partSchema.index({ supply: 1 });
partSchema.index({ price: 1 });
// Індекс для швидкого сортування по даті створення (важливо для пагінації)
partSchema.index({ createdAt: -1 });
// Індекс для числового сортування itemNumber (для XML генерації та каталогу)
partSchema.index({ itemNumberNumeric: -1 });

// Функція для нормалізації значення
function normalizeValue(value: string): string {
  if (!value) return value;
  return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

// Функція для відновлення дефісів з нормалізованого номера
function restoreDashesFromNormalized(normalized: string): string {
  if (!normalized || normalized.length < 4) return normalized;
  
  // Спробуємо знайти патерн для відновлення: ABC123456789A -> ABC-123-456-789-A
  const match = normalized.match(/^([A-Z0-9]+)([A-Z0-9]{3})([A-Z0-9]{3})([A-Z0-9]+)$/);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}-${match[4]}`;
  }
  
  // Спробуємо інший паттерн: ABC12345678 -> ABC-123-456-78
  const match2 = normalized.match(/^([A-Z0-9]+)([A-Z0-9]{3})([A-Z0-9]{3})([A-Z0-9]*)$/);
  if (match2) {
    return `${match2[1]}-${match2[2]}-${match2[3]}${match2[4] ? '-' + match2[4] : ''}`;
  }
  
  return normalized; // Якщо не можемо відновити, повернути оригінал
}

// Пре-процесор для автоматичної нормалізації
// Оновлено для сумісності з Mongoose 9.0+ (async/await замість callback)
partSchema.pre('save', async function() {
  // Нормалізація crossNumbers
  if (this.isModified('crossNumbers')) {
    this.normalizedCrossNumbers = this.crossNumbers
      .filter(Boolean)
      .map(normalizeValue);
  }
  
  // Нормалізація manufacturerNumber для пошуку (зорігінальний залишається)
  if (this.isModified('manufacturerNumber') && this.manufacturerNumber) {
    this.normalizedManufacturerNumber = normalizeValue(this.manufacturerNumber);
  }
  
  // Нормалізація itemNumber та заповнення itemNumberNumeric
  if (this.isModified('itemNumber') && this.itemNumber) {
    this.itemNumber = this.itemNumber.trim().toUpperCase();
    // Заповнюємо числове значення для сортування
    const numericValue = parseInt(this.itemNumber.replace(/\D/g, ''), 10);
    this.itemNumberNumeric = isNaN(numericValue) ? 0 : numericValue;
  }
});

// Примітка: відновлення дефісів здійснюється на рівні API запитів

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
