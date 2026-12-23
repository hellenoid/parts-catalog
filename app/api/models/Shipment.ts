import mongoose, { Document, Schema } from 'mongoose';

export interface IShipment extends Document {
  senderId: mongoose.Types.ObjectId;
  senderName: string;
  documentNumber: string; // Номер ЕН
  documentRef: string; // Ref документа
  status: string;
  statusCode: number;
  isActual: boolean; // Чи актуальна відправка
  recipientFullName?: string;
  recipientPhone?: string;
  cityRecipient?: string;
  cityRecipientRef?: string;
  recipientAddress?: string;
  warehouseRecipient?: string;
  warehouseRecipientRef?: string;
  senderFullName?: string;
  senderPhone?: string;
  citySender?: string;
  citySenderRef?: string;
  senderAddress?: string;
  warehouseSender?: string;
  warehouseSenderRef?: string;
  cost?: number;
  estimatedDeliveryDate?: Date;
  dateCreated?: Date;
  dateLastModified?: Date;
  cargoDescription?: string;
  weight?: number;
  seatsAmount?: number;
  payerType?: string;
  paymentMethod?: string;
  redelivery?: boolean;
  // Додаткові поля з TrackingDocument API
  warehouseRecipientNumber?: string;
  recipientFullNameEW?: string;
  announcedPrice?: number;
  redeliverySum?: number;
  afterpaymentOnGoodsCost?: number;
  recipientDateTime?: Date;
  datePayedKeeping?: Date;
  dateReturnCargo?: Date;
  lastTransactionDateTimeGM?: Date;
  additionalInformationEW?: string;
  lastCreatedOnTheBasisNumber?: string;
  documentCost?: number;
  storagePrice?: number;
  lastTransactionStatusGM?: string;
  senderFullNameEW?: string;
  isArchived?: boolean; // Чи архівована відправка (для "Номер не знайдено")
  manuallyUnarchivedAt?: Date; // Дата ручного розархівування (щоб не архівувати автоматично)
  // Додаткові поля з API
  additionalData?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const shipmentSchema: Schema = new Schema({
  senderId: {
    type: Schema.Types.ObjectId,
    ref: 'Sender',
    required: true
  },
  senderName: {
    type: String,
    required: true,
    trim: true
  },
  documentNumber: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  documentRef: {
    type: String,
    required: false, // Зробимо необов'язковим, якщо немає Ref
    trim: true,
    sparse: true // Дозволяємо null/undefined для unique
  },
  status: {
    type: String,
    required: true,
    trim: true
  },
  statusCode: {
    type: Number,
    required: true
  },
  isActual: {
    type: Boolean,
    default: true
  },
  recipientFullName: { type: String, trim: true },
  recipientPhone: { type: String, trim: true },
  cityRecipient: { type: String, trim: true },
  cityRecipientRef: { type: String, trim: true },
  recipientAddress: { type: String, trim: true },
  warehouseRecipient: { type: String, trim: true },
  warehouseRecipientRef: { type: String, trim: true },
  senderFullName: { type: String, trim: true },
  senderPhone: { type: String, trim: true },
  citySender: { type: String, trim: true },
  citySenderRef: { type: String, trim: true },
  senderAddress: { type: String, trim: true },
  warehouseSender: { type: String, trim: true },
  warehouseSenderRef: { type: String, trim: true },
  cost: { type: Number },
  estimatedDeliveryDate: { type: Date },
  dateCreated: { type: Date },
  dateLastModified: { type: Date },
  cargoDescription: { type: String, trim: true },
  weight: { type: Number },
  seatsAmount: { type: Number },
  payerType: { type: String, trim: true },
  paymentMethod: { type: String, trim: true },
  redelivery: { type: Boolean, default: false },
  // Додаткові поля з TrackingDocument API
  warehouseRecipientNumber: { type: String, trim: true },
  recipientFullNameEW: { type: String, trim: true },
  announcedPrice: { type: Number },
  redeliverySum: { type: Number },
  afterpaymentOnGoodsCost: { type: Number },
  recipientDateTime: { type: Date },
  datePayedKeeping: { type: Date },
  dateReturnCargo: { type: Date },
  lastTransactionDateTimeGM: { type: Date },
  additionalInformationEW: { type: String, trim: true },
  lastCreatedOnTheBasisNumber: { type: String, trim: true },
  documentCost: { type: Number },
  storagePrice: { type: Number },
  lastTransactionStatusGM: { type: String, trim: true },
  senderFullNameEW: { type: String, trim: true },
  isArchived: { type: Boolean, default: false },
  manuallyUnarchivedAt: { type: Date }, // Дата ручного розархівування
  additionalData: { type: Schema.Types.Mixed }
}, { 
  timestamps: true 
});

// Індекси для пошуку
shipmentSchema.index({ senderId: 1, isActual: 1 });
shipmentSchema.index({ senderId: 1, isArchived: 1 });
// documentNumber індекс не потрібен - він вже створюється через index: true в схемі
shipmentSchema.index({ status: 1 });
shipmentSchema.index({ dateCreated: -1 });
shipmentSchema.index({ recipientDateTime: -1 });
shipmentSchema.index({ createdAt: -1 });

const Shipment = mongoose.models.Shipment || mongoose.model<IShipment>('Shipment', shipmentSchema);

export default Shipment;

