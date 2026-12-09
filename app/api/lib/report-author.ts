import { NextRequest } from 'next/server';
import { verifyToken } from './auth';

// Returns createdBy/createdByName for the current JWT user (used by report feature)
export async function getRequestAuthor(request: NextRequest): Promise<{ createdBy?: string; createdByName?: string }> {
  const token = request.cookies.get('token')?.value;
  if (!token) return {};

  const payload = await verifyToken(token);
  if (!payload) return {};

  return {
    createdBy: (payload as any).userId || '',
    createdByName: (payload as any).name || '',
  };
}
