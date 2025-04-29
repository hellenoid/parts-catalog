import { NextResponse } from 'next/server';
import { exec } from 'child_process';
import { promisify } from 'util';
import { ApiError } from '@/app/types';

const execAsync = promisify(exec);

export async function GET() {
  try {
    const { stdout, stderr } = await execAsync('ts-node scripts/sync-from-sheets.ts');
    
    if (stderr) {
      const error = new Error(stderr) as ApiError;
      error.status = 500;
      error.code = 'SYNC_ERROR';
      throw error;
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Sync completed successfully',
      details: stdout 
    });
  } catch (error) {
    const apiError = error as ApiError;
    console.error('Sync error:', apiError);
    
    return NextResponse.json({ 
      success: false,
      error: apiError.message,
      code: apiError.code || 'UNKNOWN_ERROR',
    }, { 
      status: apiError.status || 500 
    });
  }
} 