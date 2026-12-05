import mongoose, { Document, Schema } from 'mongoose';

export interface IIncoming extends Document {
  name: string;
  number: number;
  status: 'draft' | 'completed' | 'cancelled';
  comment?: string;
  parts: any[];
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const incomingSchema: Schema = new Schema({
  name: {
    type: String,
    required: [true, 'Назва надходження обов\'язкова'],
    trim: true
  },
  number: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['draft', 'completed', 'cancelled'],
    default: 'draft'
  },
  comment: {
    type: String,
    trim: true,
    default: ''
  },
  parts: [{
    type: Schema.Types.Mixed
  }],
  createdBy: {
    type: String,
    required: true
  }
}, {
  timestamps: true
});

incomingSchema.index({ status: 1 });
incomingSchema.index({ number: 1 });

const Incoming = mongoose.models.Incoming || mongoose.model<IIncoming>('Incoming', incomingSchema, 'incomings');

export default Incoming;
