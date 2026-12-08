import mongoose, { Schema, Document } from 'mongoose';

export interface IAvtoproLink extends Document {
  partNumber: string;
  normalizedPartNumber: string;
  name: string;
  nameSource?: string;
  manufacturer: string;
  url: string;
  createdAt: Date;
  updatedAt: Date;
}

const AvtoproLinkSchema = new Schema<IAvtoproLink>({
  partNumber: {
    type: String,
    required: true,
    trim: true,
    index: true
  },
  normalizedPartNumber: {
    type: String,
    required: true,
    trim: true
  },
  name: {
    type: String,
    trim: true,
    default: ''
  },
  nameSource: {
    type: String,
    trim: true,
    default: ''
  },
  manufacturer: {
    type: String,
    trim: true,
    default: ''
  },
  url: {
    type: String,
    required: true,
    trim: true
  }
}, {
  timestamps: true
});

AvtoproLinkSchema.index({ normalizedPartNumber: 1 }, { unique: true });

export default mongoose.models.AvtoproLink || mongoose.model<IAvtoproLink>('AvtoproLink', AvtoproLinkSchema);
