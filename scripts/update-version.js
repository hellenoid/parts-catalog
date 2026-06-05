const fs = require('fs');
const path = require('path');
const { generateBuildVersion } = require('./generate-build-version');

// Функція для оновлення версії в package.json
function updateVersion() {
  const packageJsonPath = path.join(__dirname, '../package.json');
  
  try {
    // Читаємо package.json
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    
    // Перевіряємо, чи існує версія
    if (!packageJson.version) {
      console.error('Помилка: версія не знайдена в package.json');
      process.exit(1);
    }
    
    // Розбиваємо версію на частини (формат x.xx.xxx)
    const versionParts = packageJson.version.split('.');
    
    // Перевіряємо, чи версія має правильний формат
    if (versionParts.length !== 3) {
      console.error(`Помилка: некоректний формат версії: ${packageJson.version}`);
      process.exit(1);
    }
    
    const major = parseInt(versionParts[0], 10);
    const minor = parseInt(versionParts[1], 10);
    const patch = parseInt(versionParts[2], 10);
    
    // Перевіряємо, чи числа валідні
    if (isNaN(major) || isNaN(minor) || isNaN(patch)) {
      console.error(`Помилка: некоректні числові значення в версії: ${packageJson.version}`);
      process.exit(1);
    }
    
    // Інкрементуємо patch версію (xxx)
    const newPatch = patch + 1;
    const newVersion = `${major}.${minor.toString().padStart(2, '0')}.${newPatch.toString().padStart(3, '0')}`;
    
    // Оновлюємо версію
    packageJson.version = newVersion;
    
    // Записуємо оновлений package.json
    fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
    
    // Оновлюємо версію в package-lock.json
    updateVersionInLockFile(newVersion);
    
    console.log(`Версія оновлена з ${versionParts.join('.')} на ${newVersion}`);
    
    // Генеруємо build-version.json
    generateBuildVersion();
    
    return newVersion;
  } catch (error) {
    console.error('Помилка при оновленні версії:', error);
    process.exit(1);
  }
}

// Функція для оновлення версії в package-lock.json
function updateVersionInLockFile(newVersion) {
  const packageLockPath = path.join(__dirname, '../package-lock.json');
  
  try {
    if (fs.existsSync(packageLockPath)) {
      const packageLock = JSON.parse(fs.readFileSync(packageLockPath, 'utf8'));
      
      // Оновлюємо версію в package-lock.json
      if (packageLock.version) {
        packageLock.version = newVersion;
      }
      
      // Оновлюємо версію в packages якщо існує
      if (packageLock.packages && packageLock.packages['']) {
        packageLock.packages[''].version = newVersion;
      }
      
      fs.writeFileSync(packageLockPath, JSON.stringify(packageLock, null, 2));
      console.log('Версія оновлена в package-lock.json');
    }
  } catch (error) {
    console.warn('Попередження: не вдалося оновити версію в package-lock.json:', error.message);
  }
}

// Функція для отримання поточної версії з git commit hash
function getVersionWithCommitHash() {
  const { execSync } = require('child_process');
  
  try {
    // Читаємо поточну версію з package.json
    const packageJsonPath = path.join(__dirname, '../package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    
    // Спробуємо отримати короткий hash коміту
    try {
      const commitHash = execSync('git rev-parse --short HEAD', { 
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      }).trim();
      
      // Повертаємо версію з hash коміту, якщо git доступний
      if (commitHash) {
        return `${packageJson.version}+${commitHash}`;
      }
    } catch (gitError) {
      // Git недоступний, повертаємо версію без hash
      // Це нормально в GitHub Actions або інших середовищах без git
    }
    
    // Повертаємо версію без hash якщо git недоступний
    return packageJson.version;
  } catch (error) {
    console.error('Помилка при отриманні версії:', error);
    // Повертаємо базову версію якщо є помилка
    return '0.00.000';
  }
}

// Функція для інкременту minor версії (xx)
function updateMinorVersion() {
  const packageJsonPath = path.join(__dirname, '../package.json');
  
  try {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    const versionParts = packageJson.version.split('.');
    const major = parseInt(versionParts[0]);
    const minor = parseInt(versionParts[1]);
    const patch = parseInt(versionParts[2]);
    
    const newMinor = minor + 1;
    const newVersion = `${major}.${newMinor.toString().padStart(2, '0')}.000`;
    
    packageJson.version = newVersion;
    fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
    
    // Оновлюємо версію в package-lock.json
    updateVersionInLockFile(newVersion);
    
    console.log(`Minor версія оновлена з ${versionParts.join('.')} на ${newVersion}`);
    
    // Генеруємо build-version.json
    generateBuildVersion();
    
    return newVersion;
  } catch (error) {
    console.error('Помилка при оновленні minor версії:', error);
    process.exit(1);
  }
}

// Функція для інкременту major версії (x)
function updateMajorVersion() {
  const packageJsonPath = path.join(__dirname, '../package.json');
  
  try {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    const versionParts = packageJson.version.split('.');
    const major = parseInt(versionParts[0]);
    const minor = parseInt(versionParts[1]);
    const patch = parseInt(versionParts[2]);
    
    const newMajor = major + 1;
    const newVersion = `${newMajor}.01.000`;
    
    packageJson.version = newVersion;
    fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2) + '\n');
    
    // Оновлюємо версію в package-lock.json
    updateVersionInLockFile(newVersion);
    
    console.log(`Major версія оновлена з ${versionParts.join('.')} на ${newVersion}`);
    
    // Генеруємо build-version.json
    generateBuildVersion();
    
    return newVersion;
  } catch (error) {
    console.error('Помилка при оновленні major версії:', error);
    process.exit(1);
  }
}

// Експортуємо функції
module.exports = {
  updateVersion,
  updateMinorVersion,
  updateMajorVersion,
  getVersionWithCommitHash
};

// Якщо скрипт запущено напряму
if (require.main === module) {
  const command = process.argv[2];
  
  if (command === 'update') {
    updateVersion();
  } else if (command === 'minor') {
    updateMinorVersion();
  } else if (command === 'major') {
    updateMajorVersion();
  } else if (command === 'get') {
    try {
      console.log(getVersionWithCommitHash());
    } catch (error) {
      // Якщо не вдалося отримати версію з hash, повертаємо просто версію
      const packageJsonPath = path.join(__dirname, '../package.json');
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
      console.log(packageJson.version);
    }
  } else {
    console.log('Використання:');
    console.log('  node update-version.js update  - оновити patch версію (xxx)');
    console.log('  node update-version.js minor  - оновити minor версію (xx)');
    console.log('  node update-version.js major  - оновити major версію (x)');
    console.log('  node update-version.js get    - отримати версію з hash коміту');
  }
}
