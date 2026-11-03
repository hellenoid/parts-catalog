const sharp = require('sharp');
const path = require('path');

const inputPath = path.join(__dirname, '../public/icon.png');
const outputDir = path.join(__dirname, '../public');

async function generateIcons() {
  try {
    // Generate 192x192
    await sharp(inputPath)
      .resize(192, 192, { fit: 'cover' })
      .toFile(path.join(outputDir, 'icon-192x192.png'));
    console.log('✓ Generated icon-192x192.png');

    // Generate 512x512
    await sharp(inputPath)
      .resize(512, 512, { fit: 'cover' })
      .toFile(path.join(outputDir, 'icon-512x512.png'));
    console.log('✓ Generated icon-512x512.png');

    console.log('Icons generated successfully!');
  } catch (error) {
    console.error('Error generating icons:', error);
    process.exit(1);
  }
}

generateIcons();
