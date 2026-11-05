export interface CloudinaryImage {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  size?: number;
  format?: string;
}

export interface Car {
  _id: string;
  donorNumber: string;
  brand: string;
  modelName: string;
  body?: string;
  equipment?: string;
  engine?: string;
  year?: string;
  color?: string;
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
  storage?: string;
  images: string[];
  cloudinaryImages: CloudinaryImage[];
  carType?: string;
  createdAt?: string;
  partsCount?: number;
}
