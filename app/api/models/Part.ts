import mongoose from 'mongoose';

const partSchema = new mongoose.Schema({
  'item.number': String,        // Номер товара (A)
  preview: [String],           // URLs через кому (B)
  name: { 
    type: String, 
    required: true 
  },                          // Назва запчастини (C)
  'brand.name': { 
    type: String, 
    required: true 
  },                          // Бренд (D)
  model: { 
    type: String, 
    required: true 
  },                          // Модель (E)
  body: String,               // Кузов (F)
  kit: String,                // Комплект (G)
  engine: String,             // Двигатель (H)
  year: Number,               // Рік випуску (I)
  position: String,           // Позиція (J)
  side: String,               // Сторона (K)
  'donor.number': String,      // Номер донора (L)
  price: { 
    type: Number, 
    default: 0 
  },                          // Ціна (M)
  supply: String,             // Поставка (N)
  color: String,              // Колір (O)
  manufacturer: String,        // Виробник (P)
  oenumber: String,           // OE номер (Q)
  crossnumber: String,        // Крос номер (R)
  comment: String,            // Коментар (S)
  note: String,               // Примітка (T)
  condition: String,          // Стан (U)
  marking: String,            // Маркування (V)
  section: String,            // Секція (W)
  text: String,               // Текст (X)
  'record.date': Date,        // Дата запису (Y)
  quantity: { 
    type: Number, 
    default: 1 
  }                           // Кількість (Z)
}, {
  timestamps: true
});

// Створюємо індекси для пошуку
partSchema.index({ 
  name: 'text', 
  'brand.name': 'text', 
  model: 'text', 
  oenumber: 'text', 
  crossnumber: 'text',
  'item.number': 'text',
  text: 'text'
});

const Part = mongoose.models.Part || mongoose.model('Part', partSchema);

export default Part; 