import mongoose, { Schema, Document } from 'mongoose';

export interface IConditionAssessment extends Document {
  nameUA: string; // Канонічна назва українською
  nameRU?: string; // Переклад російською (опціонально)
  isActive: boolean;
  sequenceNumber: number;
  isAutoImported?: boolean; // true — створено автоматично з каталогу (Google Sheets), не користувачем

  // Метадані
  createdBy?: string;
  createdByName?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ConditionAssessmentSchema = new Schema<IConditionAssessment>({
  nameUA: {
    type: String,
    required: true,
    trim: true
  },
  nameRU: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  sequenceNumber: {
    type: Number,
    required: true,
    default: 0
  },
  isAutoImported: {
    type: Boolean,
    default: false
  },
  createdBy: {
    type: String,
    trim: true
  },
  createdByName: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

// Унікальний індекс для назви українською
ConditionAssessmentSchema.index({ nameUA: 1 }, { unique: true });

// Індекси для пошуку та сортування
ConditionAssessmentSchema.index({ isActive: 1, sequenceNumber: 1 });

// Явна назва колекції — має збігатися з db.collection('conditionAssessments')
// у app/api/lib/condition-assessments.ts
export default mongoose.models.ConditionAssessment ||
  mongoose.model<IConditionAssessment>('ConditionAssessment', ConditionAssessmentSchema, 'conditionAssessments');
