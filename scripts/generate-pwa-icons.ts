import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const publicDir = path.join(process.cwd(), 'public');

async function generateIcons() {
  try {
    console.log('Генерація PWA іконок...');

    // Створюємо SVG з текстом "AT" на чорному фоні
    const svg = `
      <svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
        <rect width="512" height="512" fill="#000000"/>
        <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" 
              font-family="Arial, sans-serif" font-size="256" font-weight="bold" fill="#ffffff">
          AT
        </text>
      </svg>
    `;

    // Створюємо іконку 192x192
    await sharp(Buffer.from(svg))
      .resize(192, 192)
      .png()
      .toFile(path.join(publicDir, 'icon-192.png'));
    console.log('Створено icon-192.png');

    // Створюємо іконку 512x512
    await sharp(Buffer.from(svg))
      .resize(512, 512)
      .png()
      .toFile(path.join(publicDir, 'icon-512.png'));
    console.log('Створено icon-512.png');

    console.log('PWA іконки успішно згенеровано!');
  } catch (error) {
    console.error('Помилка при генерації іконок:', error);
    process.exit(1);
  }
}

generateIcons();
