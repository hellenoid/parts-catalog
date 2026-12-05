// Спільний модуль для зберігання даних надходжень
// Використовуємо MongoDB, як і решта застосунку

import { Types } from 'mongoose';
import connectDB from '../lib/mongodb';
import Incoming from '../models/Incoming';

export interface IncomingData {
  id: string;
  name: string;
  number: number;
  status: 'draft' | 'completed' | 'cancelled';
  comment?: string;
  parts: any[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
}

const toPlain = (doc: any): IncomingData => ({
  id: doc._id.toString(),
  name: doc.name,
  number: doc.number,
  status: doc.status,
  comment: doc.comment || undefined,
  parts: doc.parts || [],
  createdBy: doc.createdBy,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt
});

export const getIncomings = async (status?: string): Promise<IncomingData[]> => {
  await connectDB();
  const query = status ? { status } : {};
  const docs = await Incoming.find(query).sort({ number: 1 }).lean();
  return docs.map(toPlain);
};

export const getIncomingById = async (id: string): Promise<IncomingData | null> => {
  if (!Types.ObjectId.isValid(id)) {
    return null;
  }
  await connectDB();
  const doc = await Incoming.findById(id).lean();
  return doc ? toPlain(doc) : null;
};

export const createIncoming = async (data: Omit<IncomingData, 'id' | 'number' | 'createdAt' | 'updatedAt'>): Promise<IncomingData> => {
  await connectDB();
  const count = await Incoming.countDocuments();
  const doc = await Incoming.create({
    name: data.name,
    number: count + 1,
    status: data.status,
    comment: data.comment,
    parts: data.parts || [],
    createdBy: data.createdBy
  });
  return toPlain(doc.toObject());
};

export const updateIncoming = async (id: string, updates: Partial<IncomingData>): Promise<IncomingData | null> => {
  if (!Types.ObjectId.isValid(id)) {
    return null;
  }
  await connectDB();
  const { id: _id, createdAt, updatedAt, ...safeUpdates } = updates as any;
  const doc = await Incoming.findByIdAndUpdate(
    id,
    { $set: safeUpdates },
    { new: true, runValidators: true }
  ).lean();
  return doc ? toPlain(doc) : null;
};

export const deleteIncoming = async (id: string): Promise<boolean> => {
  if (!Types.ObjectId.isValid(id)) {
    return false;
  }
  await connectDB();
  const result = await Incoming.findByIdAndDelete(id);
  return !!result;
};
