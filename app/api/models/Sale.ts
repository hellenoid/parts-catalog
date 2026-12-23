import mongoose, { Document, Schema } from 'mongoose';

export interface ISale extends Document {
  saleNumber?: string; // Унікальний номер угоди
  carId?: string;
  partIds: string[];
  invoiceIds?: string[]; // ID накладних, доданих до угоди
  saleItems?: Array<{ // Всі товари в замовленні (включаючи з каталогу) з цінами
    partId?: string; // ID запчастини з каталогу (якщо є)
    itemNumber: string;
    name: string;
    brandModel?: string;
    quantity: number;
    price: number;
    price1?: number;
    price2?: number;
    priceExtra?: number;
    priceExtraPlus?: number;
    pricePercent?: number;
    returnedQuantity?: number;
    isReplacement?: boolean; // Чи є цей товар заміною для іншого
    originalSaleId?: string; // ID оригінального замовлення, де був замінений товар
    originalItemId?: string; // ID або itemNumber заміненого товару
    originalItemData?: any; // Збережені оригінальні дані товару для відновлення
    replacementInvoiceId?: string; // ID накладної для товару-заміни
  }>;
  manualItems?: Array<{ // Товари, додані вручну (без partId) - залишається для сумісності
    itemNumber: string;
    name: string;
    brandModel?: string;
    quantity: number;
    price: number;
    price1?: number;
    price2?: number;
    priceExtra?: number;
    priceExtraPlus?: number;
    pricePercent?: number;
  }>;
  deliveryMethod?: string; // Спосіб доставки
  /** Розподіл у звіті: суми #1/#2/% — на «Сайт», Екстра та Заробіток — на відповідального */
  websiteSalesSplit?: boolean;
  websiteOrderNumber?: string; // Номер замовлення з сайту
  responsibleUserId?: string; // ID відповідального користувача
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  saleDate: Date;
  amount: number;
  currency: string;
  amountInUSD: number;
  status: string;
  paymentMethod?: string;
  paymentInfo?: { // Детальна інформація про оплату
    type: 'cod' | 'fop' | 'transfer' | 'cash';
    prepaymentAmount?: number;
    prepaymentSource?: 'fop' | 'transfer';
    prepaymentSenderId?: string;
    prepaymentSenderName?: string;
    controlAmount?: number;
    fopSenderId?: string;
    fopSenderName?: string;
    fopAmount?: number;
    paidAt?: string; // ISO-дата внесення оплати
    codSenderName?: string; // Відправник(и) накладної для накладеного платежу
    cashCurrency?: string;
  };
  notes?: string;
  declaredValue?: number; // Оголошена вартість відправки в грн
  usdRate?: number; // Курс USD
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const saleSchema: Schema = new Schema({
  saleNumber: {
    type: String,
    trim: true,
    unique: true,
    sparse: true // Дозволяємо null значення, але унікальність для не-null
  },
  carId: {
    type: String,
    trim: true
  },
  partIds: {
    type: [String],
    default: []
  },
  invoiceIds: {
    type: [String],
    default: []
  },
  saleItems: {
    type: [{
      partId: { type: String },
      itemNumber: { type: String, required: true },
      name: { type: String, required: true },
      brandModel: { type: String },
      quantity: { type: Number, required: true, min: 1 },
      price: { type: Number, required: true, min: 0 },
      price1: { type: Number, min: 0 },
      price2: { type: Number, min: 0 },
      priceExtra: { type: Number, min: 0 },
      priceExtraPlus: { type: Number, min: 0 },
      pricePercent: { type: Number, min: 0, max: 100 },
      returnedQuantity: { type: Number, min: 0, default: 0 },
      isReplacement: { type: Boolean, default: false },
      originalSaleId: { type: String },
      originalItemId: { type: String },
      originalItemData: { type: mongoose.Schema.Types.Mixed },
      replacementInvoiceId: { type: String }
    }],
    default: []
  },
  manualItems: {
    type: [{
      itemNumber: { type: String, required: true },
      name: { type: String, required: true },
      brandModel: { type: String },
      quantity: { type: Number, required: true, min: 1 },
      price: { type: Number, required: true, min: 0 },
      price1: { type: Number, min: 0 },
      price2: { type: Number, min: 0 },
      priceExtra: { type: Number, min: 0 },
      priceExtraPlus: { type: Number, min: 0 },
      pricePercent: { type: Number, min: 0, max: 100 }
    }],
    default: []
  },
  deliveryMethod: {
    type: String,
    trim: true,
    enum: ['nova-poshta', 'self-pickup']
  },
  websiteSalesSplit: {
    type: Boolean,
    default: false
  },
  websiteOrderNumber: {
    type: String,
    trim: true
  },
  responsibleUserId: {
    type: String,
    trim: true
  },
  customerName: {
    type: String,
    trim: true,
    maxLength: [200, 'Ім\'я клієнта не може бути довшим ніж 200 символів']
  },
  customerPhone: {
    type: String,
    trim: true,
    maxLength: [50, 'Телефон не може бути довшим ніж 50 символів']
  },
  customerEmail: {
    type: String,
    trim: true,
    lowercase: true,
    maxLength: [200, 'Email не може бути довшим ніж 200 символів']
  },
  saleDate: {
    type: Date,
    required: [true, 'Дата продажу обов\'язкова'],
    default: Date.now
  },
  amount: {
    type: Number,
    required: [true, 'Сума продажу обов\'язкова'],
    min: [0, 'Сума не може бути від\'ємною']
  },
  currency: {
    type: String,
    required: [true, 'Валюта обов\'язкова'],
    enum: ['USD', 'EUR', 'UAH'],
    default: 'USD'
  },
  amountInUSD: {
    type: Number,
    required: [true, 'Сума в USD обов\'язкова'],
    min: [0, 'Сума в USD не може бути від\'ємною']
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'cancelled'],
    default: 'completed'
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'card', 'fop', 'transfer', 'other'],
    trim: true
  },
  paymentInfo: {
    type: mongoose.Schema.Types.Mixed,
    default: undefined,
    required: false
  },
  notes: {
    type: String,
    trim: true,
    maxLength: [1000, 'Примітки не можуть бути довшими ніж 1000 символів']
  },
  declaredValue: {
    type: Number,
    default: undefined,
    required: false
  },
  usdRate: {
    type: Number,
    default: undefined,
    required: false
  },
  createdBy: {
    type: String,
    trim: true
  }
}, {
  timestamps: true,
  strict: true, // Явно вказуємо strict, але paymentInfo вже описане в схемі
  strictQuery: false // Дозволяємо запити з полями, яких немає в схемі
});

// Індекси для швидкого пошуку
saleSchema.index({ saleDate: -1 });
saleSchema.index({ status: 1 });
saleSchema.index({ carId: 1 });
saleSchema.index({ createdBy: 1 });
saleSchema.index({ createdAt: -1 });
// saleNumber індекс не потрібен - він вже створюється через unique: true в схемі

// Видаляємо кешовану модель, щоб нові поля схеми (напр. websiteOrderNumber) не відкидались strict-режимом
if (mongoose.models.Sale) {
  delete mongoose.models.Sale;
}

const Sale = mongoose.model<ISale>('Sale', saleSchema, 'sales');

export { Sale };
export default Sale;
