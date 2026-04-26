import { NextResponse } from 'next/server';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

export async function GET() {
  try {
    // Читаємо версію з package.json
    const packageJsonPath = path.join(process.cwd(), 'package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    
    let commitHash = '';
    let buildTime = '';
    
    try {
      // Отримуємо короткий hash коміту
      commitHash = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
      
      // Отримуємо час останнього коміту
      const commitTime = execSync('git log -1 --format=%ci', { encoding: 'utf8' }).trim();
      buildTime = new Date(commitTime).toISOString();
    } catch (error) {
      // Якщо git недоступний, використовуємо час збірки
      buildTime = new Date().toISOString();
    }
    
    // Формуємо повну версію
    const fullVersion = commitHash ? `${packageJson.version}+${commitHash}` : packageJson.version;
    
    return NextResponse.json({
      version: packageJson.version,
      fullVersion,
      commitHash,
      buildTime,
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    return NextResponse.json({
      error: 'Помилка при отриманні версії',
      details: error.message
    }, { status: 500 });
  }
}
