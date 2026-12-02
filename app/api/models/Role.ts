import mongoose from 'mongoose';

const roleSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  displayName: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  permissions: {
    catalog: { type: Boolean, default: true },
    catalogEdit: { type: Boolean, default: false },
    cars: { type: Boolean, default: true },
    carsDonors: { type: Boolean, default: true },
    carsRestored: { type: Boolean, default: true },
    createRestored: { type: Boolean, default: false },
    admin: { type: Boolean, default: false },
    users: { type: Boolean, default: false },
    reports: { type: Boolean, default: false },
    settings: { type: Boolean, default: false },
    tools: { type: Boolean, default: false },
    toolsAccess: { type: mongoose.Schema.Types.Mixed, default: null },
    profile: { type: Boolean, default: true },
    manageRoles: { type: Boolean, default: false },
    telegram: { type: Boolean, default: false },
    incoming: { type: Boolean, default: false },
    incomingEdit: { type: Boolean, default: false },
    shipments: { type: Boolean, default: false },
    shipmentsView: { type: Boolean, default: false },
    shipmentsEdit: { type: Boolean, default: false },
    sales: { type: Boolean, default: false },
    salesView: { type: Boolean, default: false },
    salesEdit: { type: Boolean, default: false }
  },
  isSystem: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Видаляємо кешовану модель, якщо вона існує, щоб застосувати нову схему
if (mongoose.models.Role) {
  delete mongoose.models.Role;
}

const Role = mongoose.model('Role', roleSchema);
export default Role;
