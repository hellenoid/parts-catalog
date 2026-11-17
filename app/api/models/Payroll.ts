import mongoose from 'mongoose';
import User from './User';

// Схема для запису про отримання коштів користувачем
const paymentRecordSchema = new mongoose.Schema({
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  paymentDate: {
    type: Date,
    required: true
  },
  currency: {
    type: String,
    enum: ['UAH', 'USD'],
    default: 'UAH'
  },
  period: {
    year: { type: Number, required: true },
    month: { type: Number, required: true }
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  // Додаткові поля для автоматичного списання з USD балансу
  isAutoDeducted: {
    type: Boolean,
    default: false
  },
  relatedUahPayment: {
    type: Number,
    required: false
  },
  exchangeRate: {
    type: Number,
    required: false
  },
  // Поля для ручної конвертації
  originalCurrency: {
    type: String,
    enum: ['UAH', 'USD'],
    required: false
  },
  // Коментар до виплати
  comment: {
    type: String,
    required: false
  }
}, { _id: true, strict: false }); // strict: false дозволяє зберігати додаткові поля

// Схема для запису користувача з відсотком (спрощена версія userPayrollSchema)
const percentageUserPayrollSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  userName: {
    type: String,
    required: true
  },
  calculatedAmount: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  receivedAmount: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  balance: {
    type: Number,
    required: true,
    default: 0
  },
  payments: [paymentRecordSchema],
  isActive: {
    type: Boolean,
    default: true
  },
  // Додаткові поля для відстеження заробітку
  ordersCount: {
    type: Number,
    default: 0
  },
  percent1Amount: {
    type: Number,
    default: 0
  },
  percent2Amount: {
    type: Number,
    default: 0
  },
  extra: {
    type: Number,
    default: 0
  },
  // Додаткова сума залишку, яку можна вручну додати (тільки якщо немає записів за попередній місяць)
  manualPreviousBalance: {
    type: Number,
    default: 0,
    min: 0
  }
}, { _id: true });

// Схема для запису користувача в зарплатній відомості за місяць
const userPayrollSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  userName: {
    type: String,
    required: true
  },
  salaryType: {
    type: String,
    enum: ['fixed', 'daily'],
    default: 'fixed',
    required: true
  },
  salary: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  salaryCurrency: {
    type: String,
    enum: ['UAH', 'USD'],
    default: 'UAH',
    required: true
  },
  salaryUSD: {
    type: Number,
    required: false,
    min: 0,
    default: 0
  },
  hourlyRate: {
    type: Number,
    required: false,
    min: 0,
    default: 0
  },
  workedHours: {
    type: Number,
    required: false,
    min: 0,
    default: 0
  },
  workingDays: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  workedDays: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  absentDays: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  calculatedAmount: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  receivedAmount: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  balance: {
    type: Number,
    required: true,
    default: 0
  },
  payments: [paymentRecordSchema],
  isActive: {
    type: Boolean,
    default: true
  },
  roundToTen: {
    type: Boolean,
    default: false
  },
  autoFillDays: {
    type: Boolean,
    default: true
  },
  markedDates: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  // Баланс з попереднього місяця
  previousBalance: {
    type: Number,
    default: 0
  },
  // Додаткова сума залишку, яку можна вручну додати (тільки якщо немає записів за попередній місяць)
  manualPreviousBalance: {
    type: Number,
    default: 0,
    min: 0
  }
}, { _id: true });

// Основна схема зарплатної відомості
const payrollSchema = new mongoose.Schema({
  year: {
    type: Number,
    required: true,
    min: 2000,
    max: 2100
  },
  month: {
    type: Number,
    required: true,
    min: 1,
    max: 12
  },
  users: [userPayrollSchema],
  percentageUsers: {
    type: [percentageUserPayrollSchema],
    default: []
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

function getEntryUserId(userId: any): string {
  if (!userId) return '';
  if (typeof userId === 'object') {
    if ('_id' in userId) return String(userId._id);
    return String(userId);
  }
  return String(userId);
}

// Legacy records may miss userName; mongoose `required` validation fails on save otherwise.
// Backfill names for both `users` and `percentageUsers` before every save.
payrollSchema.pre('save', async function () {
  const pending: { entry: any; id: string }[] = [];

  for (const list of [this.users, this.percentageUsers]) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (!entry || (entry.userName && String(entry.userName).trim()) || !entry.userId) continue;

      const populatedName =
        typeof entry.userId === 'object' && entry.userId !== null
          ? (entry.userId as any).name
          : undefined;
      if (populatedName) {
        entry.userName = String(populatedName);
        continue;
      }

      const id = getEntryUserId(entry.userId);
      if (id) {
        pending.push({ entry, id });
      } else {
        entry.userName = 'Unknown';
      }
    }
  }

  if (pending.length === 0) return;

  const ids = [...new Set(pending.map((p) => p.id))];
  const users = await User.find({ _id: { $in: ids } }).select('name').lean();
  const nameById = new Map(users.map((u: any) => [u._id.toString(), u.name]));

  for (const { entry, id } of pending) {
    entry.userName = nameById.get(id) || `User_${id}`;
  }
});

// Індекс для унікальності комбінації рік-місяць
payrollSchema.index({ year: 1, month: 1 }, { unique: true });

const Payroll = mongoose.models.Payroll || mongoose.model('Payroll', payrollSchema);
export default Payroll;

