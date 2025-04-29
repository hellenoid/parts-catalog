import { NextResponse } from 'next/server';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export async function GET() {
  try {
    // Запускаємо скрипт синхронізації
    const { stdout, stderr } = await execAsync('npm run sync');
    
    if (stderr) {
      console.error('Помилка синхронізації:', stderr);
      return NextResponse.json({ 
        error: 'Помилка під час синхронізації',
        details: stderr
      }, { status: 500 });
    }

    return NextResponse.json({ 
      message: 'Синхронізація успішно завершена',
      output: stdout
    });
  } catch (error: any) {
    console.error('Помилка під час виконання синхронізації:', error);
    return NextResponse.json({ 
      error: 'Помилка під час виконання синхронізації',
      details: error.message
    }, { status: 500 });
  }
} 