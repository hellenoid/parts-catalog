import mongoose, { Document, Schema } from 'mongoose';

export interface ICar extends Document {
  donorNumber?: string;
  images: string[];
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
  note?: string;
  price?: number;
  supply?: string;
  carType?: 'donor' | 'restored'; // Тип автомобіля: донор або на продаж
}

const carSchema: Schema = new Schema({
  donorNumber: { type: String, trim: true },
  images: [{ type: String, trim: true }],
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
  note: { type: String, trim: true },
  price: { type: Number },
  supply: { type: String, trim: true },
  carType: { type: String, enum: ['donor', 'restored'], default: 'donor' },
}, { timestamps: true });

const Car = mongoose.models.Car || mongoose.model<ICar>('Car', carSchema);

export default Car; 
