import mongoose, { Document, Schema } from 'mongoose';

export interface CloudinaryImage {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  size?: number;
  format?: string;
}

export interface ICar extends Document {
  donorNumber?: string;
  images: string[];
  cloudinaryImages?: CloudinaryImage[];
  storage?: string;
  brand: string;
  modelName: string;
  body?: string;
  equipment?: string;
  engine?: string;
  year?: string;
  color?: string;
  status?: string;
  description?: string;
  steeringWheel?: string;
  driveTrain?: string;
  transmissionType?: string;
  transmissionModel?: string;
  vin?: string;
  mileage?: number;
  mileageUnit?: string;
  note?: string;
  price?: number;
  supply?: string;
  carType?: 'donor' | 'restored'; // Тип автомобіля: донор або на продаж
}

const carSchema: Schema = new Schema({
  donorNumber: { type: String, trim: true },
  images: [{ type: String, trim: true }],
  cloudinaryImages: [{
    url: { type: String, trim: true },
    publicId: { type: String, trim: true },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    size: { type: Number, default: 0 },
    format: { type: String, trim: true, default: '' }
  }],
  storage: { type: String, trim: true },
  brand: { type: String, required: true, trim: true },
  modelName: { type: String, required: true, trim: true },
  body: { type: String, trim: true },
  equipment: { type: String, trim: true },
  engine: { type: String, trim: true },
  year: { type: String, trim: true },
  color: { type: String, trim: true },
  status: { type: String, trim: true },
  description: { type: String, trim: true },
  steeringWheel: { type: String, trim: true },
  driveTrain: { type: String, trim: true },
  transmissionType: { type: String, trim: true },
  transmissionModel: { type: String, trim: true },
  vin: { type: String, trim: true, unique: true, sparse: true },
  mileage: { type: Number },
  mileageUnit: { type: String, trim: true, default: 'km' },
  note: { type: String, trim: true },
  price: { type: Number },
  supply: { type: String, trim: true },
  carType: { type: String, enum: ['donor', 'restored'], default: 'donor' },
}, { timestamps: true });

const Car = mongoose.models.Car || mongoose.model<ICar>('Car', carSchema);

export default Car; 
