import mongoose, { Document, Schema } from 'mongoose';

export interface IExpense {
  id?: string;
  date: Date;
  amount: number;
  currency: string;
  amountInUSD: number;
  description?: string;
}

export interface ICarRestored extends Document {
  brand: string;
  modelName: string;
  bodyType?: string;
  restoredNumber: string;
  equipment?: string;
  engine?: string;
  year?: string;
  mileage?: number;
  mileageUnit?: string;
  color?: string;
  vin?: string;
  note?: string;
  images?: string[];
  videos?: string[];
  cloudinaryImages?: CloudinaryImage[];
  expenses?: IExpense[];
  status?: 'available' | 'sold' | 'in_transit';
  responsible?: string;
  rewardAmount?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CloudinaryImage {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  size?: number;
  format?: string;
}

const carRestoredSchema: Schema = new Schema({
  brand: {
    type: String,
    required: [true, 'Марка обов\'язкова'],
    trim: true
  },
  modelName: {
    type: String,
    required: [true, 'Модель обов\'язкова'],
    trim: true
  },
  bodyType: {
    type: String,
    trim: true,
    default: ''
  },
  restoredNumber: {
    type: String,
    required: [true, 'Номер обов\'язковий'],
    trim: true,
    unique: true
  },
  equipment: {
    type: String,
    trim: true,
    default: ''
  },
  engine: {
    type: String,
    trim: true,
    default: ''
  },
  year: {
    type: String,
    trim: true,
    default: ''
  },
  mileage: {
    type: Number,
    min: 0,
    default: 0
  },
  mileageUnit: {
    type: String,
    enum: ['km', 'mi'],
    default: 'km'
  },
  color: {
    type: String,
    trim: true,
    default: ''
  },
  vin: {
    type: String,
    trim: true,
    unique: true,
    sparse: true,
    default: ''
  },
  note: {
    type: String,
    trim: true,
    default: ''
  },
  images: [{
    type: String,
    trim: true
  }],
  videos: [{
    type: String,
    trim: true
  }],
  cloudinaryImages: [{
    url: {
      type: String,
      trim: true
    },
    publicId: {
      type: String,
      trim: true
    },
    width: {
      type: Number,
      default: 0
    },
    height: {
      type: Number,
      default: 0
    },
    size: {
      type: Number,
      default: 0
    },
    format: {
      type: String,
      trim: true,
      default: ''
    }
  }],
  expenses: [{
    id: {
      type: String,
      trim: true
    },
    date: {
      type: Date,
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    currency: {
      type: String,
      required: true,
      enum: ['USD', 'EUR', 'UAH'],
      default: 'USD'
    },
    amountInUSD: {
      type: Number,
      required: true,
      min: 0
    },
    description: {
      type: String,
      trim: true,
      maxLength: 500
    }
  }],
  status: {
    type: String,
    enum: ['available', 'sold', 'in_transit'],
    default: 'available'
  },
  responsible: {
    type: String,
    trim: true,
    default: ''
  },
  rewardAmount: {
    type: Number,
    min: 0,
    default: 0
  }
}, { 
  timestamps: true 
});

// Індекси для пошуку
carRestoredSchema.index({ brand: 1, modelName: 1 });
// restoredNumber індекс не потрібен - він вже створюється через unique: true в схемі
carRestoredSchema.index({ year: 1 });
// vin індекс не потрібен - він вже створюється через unique: true, sparse: true в схемі
carRestoredSchema.index({ status: 1 });

const CarRestored = mongoose.models.CarRestored || mongoose.model<ICarRestored>('CarRestored', carRestoredSchema, 'car_restoreds');

export default CarRestored;
