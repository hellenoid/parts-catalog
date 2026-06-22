import mongoose, { Schema, Document } from 'mongoose';

export interface ISystemConfig extends Document {
  lastPrtNumber: number;
  updatedAt: Date;
}

const SystemConfigSchema = new Schema<ISystemConfig>(
  {
    lastPrtNumber: {
      type: Number,
      default: 0,
      required: true
    },
    updatedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

// Переконаємося, що існує тільки один запис конфігурації
SystemConfigSchema.index({}, { unique: true });

export default mongoose.models.SystemConfig || mongoose.model<ISystemConfig>('SystemConfig', SystemConfigSchema);
