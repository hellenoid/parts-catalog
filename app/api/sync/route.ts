import { NextResponse } from 'next/server';
import { exec } from 'child_process';
import { promisify } from 'util';
import { ApiError } from '@/app/types';

const execAsync = promisify(exec);

export async function GET() {
  try {
    const command = 'npx ts-node scripts/improved-sync.ts';
    console.log(`Running command: ${command}`);

    const { stdout, stderr } = await execAsync(command, {
      env: {
        ...process.env,
        MONGODB_URI: process.env.MONGODB_URI,
        SHEETS_CATALOG_URL: process.env.SHEETS_CATALOG_URL,
        SHEETS_CARS_URL: process.env.SHEETS_CARS_URL,
      },
    });
    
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