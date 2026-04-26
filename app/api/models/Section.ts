import mongoose, { Document, Schema } from 'mongoose';

export interface ISection extends Document {
  name: string;
  displayName: string;
  description?: string;
  type: 'catalog' | 'cars';
  category?: string; // 'donors' | 'restored' для cars
  isActive: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const sectionSchema: Schema = new Schema({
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
  type: {
    type: String,
    enum: ['catalog', 'cars'],
    required: true
  },
  category: {
    type: String,
    enum: ['donors', 'restored']
  },
  isActive: {
    type: Boolean,
    default: true
  },
  order: {
    type: Number,
    default: 0
  }
}, { 
  timestamps: true 
});

// Індекси
sectionSchema.index({ type: 1, category: 1 });
sectionSchema.index({ order: 1 });

const Section = mongoose.models.Section || mongoose.model<ISection>('Section', sectionSchema);

export default Section;
