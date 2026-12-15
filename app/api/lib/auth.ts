import { jwtVerify } from 'jose';
import { NextRequest } from 'next/server';
import User from '../models/User';

const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'your-secret-key');

export async function verifyToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload;
  } catch (error) {
    return null;
  }
}

export async function getCurrentUser(request: NextRequest) {
  const token = request.cookies.get('token')?.value;
  if (!token) {
    return null;
  }

  const decoded = await verifyToken(token);
  const userId = decoded && (decoded as any).userId ? String((decoded as any).userId) : null;
  if (!userId) {
    return null;
  }

  try {
    return await User.findById(userId);
  } catch {
    return null;
  }
}

export default verifyToken;
