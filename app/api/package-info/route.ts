import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  try {
    const packageJsonPath = path.join(process.cwd(), 'package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

    return NextResponse.json({
      version: packageJson.version,
      nextjsVersion: packageJson.dependencies?.next?.replace('^', '') || '14.x',
    });
  } catch (error: any) {
    return NextResponse.json({
      version: '1.0.0',
      nextjsVersion: '14.x',
    });
  }
}
