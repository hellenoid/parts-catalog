const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
const packageLock = JSON.parse(fs.readFileSync(path.join(__dirname, '../package-lock.json'), 'utf8'));

const allDeps = { ...packageJson.dependencies, ...packageJson.devDependencies };

// Отримуємо реально встановлені версії через npm list
let npmListOutput = '';
try {
  npmListOutput = execSync('npm list --depth=0 --json', { encoding: 'utf8', cwd: path.join(__dirname, '..') });
} catch (e) {
  // npm list може повертати помилки, але все одно виводить дані
  npmListOutput = e.stdout || '';
}

let npmList = {};
try {
  npmList = JSON.parse(npmListOutput);
} catch (e) {
  console.log('⚠️  Не вдалося отримати npm list, використовуємо package-lock.json');
}

console.log('='.repeat(80));
console.log('ПЕРЕВІРКА ВЕРСІЙ ПАКЕТІВ');
console.log('='.repeat(80));
console.log(`Node.js версія: ${process.version}`);
console.log();

const issues = [];
const ok = [];

Object.keys(allDeps).forEach(name => {
  const wantedRange = allDeps[name];
  const lockPkg = packageLock.packages[`node_modules/${name}`] || packageLock.packages[name];
  
  // Отримуємо реально встановлену версію з npm list
  let actuallyInstalled = null;
  if (npmList.dependencies && npmList.dependencies[name]) {
    actuallyInstalled = npmList.dependencies[name].version;
  }
  
  if (!lockPkg || !lockPkg.version) {
    issues.push({ 
      name, 
      wanted: wantedRange, 
      lockVersion: 'NOT FOUND',
      installed: actuallyInstalled || 'NOT FOUND', 
      status: '❌' 
    });
    return;
  }
  
  const lockVersion = lockPkg.version;
  const installed = actuallyInstalled || lockVersion;
  const wanted = wantedRange.replace(/[\^~]/, '');
  
  // Перевіряємо, чи встановлена версія відповідає діапазону
  let status = '✅';
  let note = '';
  
  // Перевірка відповідності Node.js версії для @types/node
  if (name === '@types/node') {
    const nodeVersion = process.version.match(/v(\d+)\.(\d+)\.(\d+)/);
    if (nodeVersion) {
      const nodeMajor = parseInt(nodeVersion[1]);
      const nodeMinor = parseInt(nodeVersion[2]);
      const nodePatch = parseInt(nodeVersion[3]);
      const typesMajor = parseInt(installed.split('.')[0]);
      const typesMinor = parseInt(installed.split('.')[1]);
      const typesPatch = parseInt(installed.split('.')[2]);
      
      if (typesMajor !== nodeMajor) {
        status = '❌';
        note = `(Node.js ${nodeMajor}.${nodeMinor}.${nodePatch}, але @types/node ${typesMajor}.x - мажорна версія не співпадає!)`;
      } else if (typesMinor !== nodeMinor) {
        // @types/node не завжди має точну відповідність мінорним версіям Node.js
        // Але показуємо це як попередження
        status = '⚠️';
        note = `(Node.js ${nodeMajor}.${nodeMinor}.${nodePatch}, але @types/node ${installed} - мінорна версія не співпадає. Це може працювати, але не ідеально)`;
      } else if (typesPatch !== nodePatch) {
        // Це нормально - patch версії можуть відрізнятися
      }
    }
  }
  
  if (wantedRange.startsWith('^')) {
    // ^ означає сумісність з мажорною версією
    const wantedMajor = parseInt(wanted.split('.')[0]);
    const installedMajor = parseInt(installed.split('.')[0]);
    if (installedMajor !== wantedMajor && status === '✅') {
      status = '⚠️';
      note = `(мажорна версія не співпадає: хочемо ${wantedMajor}.x, встановлено ${installedMajor}.x)`;
    }
  } else if (wantedRange.startsWith('~')) {
    // ~ означає сумісність з мінорною версією
    const wantedMinor = wanted.split('.').slice(0, 2).join('.');
    const installedMinor = installed.split('.').slice(0, 2).join('.');
    if (installedMinor !== wantedMinor && status === '✅') {
      status = '⚠️';
      note = `(мінорна версія не співпадає)`;
    }
  } else if (!wantedRange.includes('://')) {
    // Точна версія
    if (installed !== wanted && status === '✅') {
      status = '❌';
      note = `(не співпадає!)`;
    }
  }
  
  // Перевірка, чи lock версія відповідає встановленій
  if (actuallyInstalled && lockVersion !== actuallyInstalled) {
    status = '⚠️';
    note = `${note ? note + ' ' : ''}(package-lock.json: ${lockVersion}, але встановлено: ${actuallyInstalled})`;
  }
  
  if (status === '✅') {
    ok.push({ name, wanted: wantedRange, installed, lockVersion, status });
  } else {
    issues.push({ name, wanted: wantedRange, installed, lockVersion, status, note });
  }
});

// Виводимо проблемні пакети
if (issues.length > 0) {
  console.log('⚠️  ПРОБЛЕМНІ ВЕРСІЇ:');
  console.log('-'.repeat(80));
  issues.forEach(pkg => {
    console.log(`${pkg.status} ${pkg.name}`);
    console.log(`   Хочемо: ${pkg.wanted}`);
    console.log(`   package-lock.json: ${pkg.lockVersion || 'N/A'}`);
    console.log(`   Встановлено: ${pkg.installed || 'N/A'}`);
    if (pkg.note) {
      console.log(`   ${pkg.note}`);
    }
    console.log();
  });
}

// Виводимо OK версії (тільки важливі)
const important = ['mongodb', 'mongoose', 'next', 'react', 'react-dom', 'typescript', '@types/node'];
const importantOk = ok.filter(pkg => important.includes(pkg.name));

if (importantOk.length > 0) {
  console.log('✅ ВАЖЛИВІ ПАКЕТИ (OK):');
  console.log('-'.repeat(80));
  importantOk.forEach(pkg => {
    console.log(`${pkg.status} ${pkg.name}: ${pkg.installed} (запит: ${pkg.wanted})`);
  });
  console.log();
}

console.log('='.repeat(80));
console.log(`Всього перевірено: ${Object.keys(allDeps).length} пакетів`);
console.log(`✅ OK: ${ok.length}`);
console.log(`⚠️  Проблем: ${issues.length}`);
console.log('='.repeat(80));
