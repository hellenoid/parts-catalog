const fs = require('fs');
const path = require('path');

// Функція для генерації build-version.json
function generateBuildVersion() {
  try {
    // Читаємо package.json
    const packageJsonPath = path.join(__dirname, '../package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    
    // Отримуємо версію
    const version = packageJson.version || '0.00.000';
    
    // Генеруємо timestamp
    const buildTime = new Date().toISOString();
    
    // Генеруємо унікальний build ID
    const buildId = `${version}-${Date.now()}`;
    
    // Створюємо об'єкт build version
    const buildVersion = {
      version,
      buildTime,
      buildId
    };
    
    // Перевіряємо, чи існує папка public
    const publicDir = path.join(__dirname, '../public');
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, { recursive: true });
    }
    
    // Записуємо build-version.json в public
    const buildVersionPath = path.join(publicDir, 'build-version.json');
    fs.writeFileSync(buildVersionPath, JSON.stringify(buildVersion, null, 2));
    
    console.log(`✅ Generated build version: ${buildId}`);
    console.log(`   Version: ${version}`);
    console.log(`   Build Time: ${buildTime}`);
    
    return buildVersion;
  } catch (error) {
    console.error('❌ Error generating build version:', error);
    process.exit(1);
  }
}

// Якщо скрипт запущено напряму
if (require.main === module) {
  generateBuildVersion();
}

// Експортуємо функцію
module.exports = { generateBuildVersion };
