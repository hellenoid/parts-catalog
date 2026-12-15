import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: false,
    unique: true,
    sparse: true,
    trim: true,
    lowercase: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  roles: {
    type: [String],
    default: []
  },
  // @deprecated Легасі-поле, замінено на roles[]. Залишено для читання до міграції.
  role: {
    type: String
  },
  permissions: {
    catalog: { type: Boolean, default: true },
    catalogEdit: { type: Boolean, default: false },
    carsDonors: { type: Boolean, default: true }, // Донори
    carsDonorsEdit: { type: Boolean, default: false }, // Створення/редагування донорів
    carsRestored: { type: Boolean, default: true }, // На продаж
    createRestored: { type: Boolean, default: false }, // Створення карток автомобілів на продаж
    admin: { type: Boolean, default: false },
    users: { type: Boolean, default: false },
    reports: { type: Boolean, default: false },
    settings: { type: Boolean, default: false },
    tools: { type: Boolean, default: false }, // Інструменти
    toolsAccess: { type: mongoose.Schema.Types.Mixed, default: null }, // Вибірковий доступ до інструментів (null = всі)
    profile: { type: Boolean, default: true },
    manageRoles: { type: Boolean, default: false },
    telegram: { type: Boolean, default: true },
    incoming: { type: Boolean, default: false }, // Надходження
    incomingEdit: { type: Boolean, default: false }, // Редагування надходжень
    shipments: { type: Boolean, default: false }, // Відправки
    shipmentsView: { type: Boolean, default: false }, // Перегляд відправок (з можливістю оновлення)
    shipmentsEdit: { type: Boolean, default: false }, // Додавання/редагування відправок
    shipmentsViewScope: { type: String, default: 'all' }, // Обсяг доступу до відправок: 'all' або 'own'
    sales: { type: Boolean, default: false }, // Продажі (повний доступ)
    salesView: { type: Boolean, default: false }, // Перегляд продажів
    salesEdit: { type: Boolean, default: false } // Додавання/редагування продажів
  },
  active: {
    type: Boolean,
    default: true
  },
  phone: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  lastLoginAt: {
    type: Date,
    default: null
  }
});

// Видаляємо кешовану модель, якщо вона існує, щоб застосувати нову схему
if (mongoose.models.User) {
  delete mongoose.models.User;
}

const User = mongoose.model('User', userSchema);
export { User };
export default User; 
