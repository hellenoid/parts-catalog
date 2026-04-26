const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Функція для визначення типу змін автоматично
function detectChangeType() {
    console.log('Аналізуючи зміни для визначення типу оновлення...');
    
    try {
        // Отримуємо список змінених файлів
        const changedFiles = execSync('git diff --name-only HEAD~1 HEAD', { encoding: 'utf8' });
        
        // Перевіряємо чи є зміни в основних файлах
        if (changedFiles.match(/(app\/|components\/|api\/)/)) {
            // Перевіряємо чи є нові файли
            if (changedFiles.match(/^app\/.*\.tsx?$|^components\/.*\.tsx?$/m)) {
                return 'minor';  // Нові компоненти або сторінки
            } else {
                return 'patch';  // Зміни в існуючих файлах
            }
        } else {
            return 'patch';  // За замовчуванням patch
        }
    } catch (error) {
        console.log('Не вдалося проаналізувати зміни, використовую patch');
        return 'patch';
    }
}

// Функція для оновлення версії
function updateVersion(type = 'auto') {
    if (type === 'auto') {
        type = detectChangeType();
    }
    
    console.log(`Тип оновлення: ${type}`);
    
    let command;
    switch (type) {
        case 'patch':
            command = 'npm run update-version';
            break;
        case 'minor':
            command = 'npm run update-minor';
            break;
        case 'major':
            command = 'npm run update-major';
            break;
        default:
            console.error(`Невідомий тип: ${type}`);
            process.exit(1);
    }
    
    // Оновлюємо версію
    execSync(command, { stdio: 'inherit' });
    
    // Отримуємо нову версію
    const newVersion = execSync('npm run get-version --silent', { encoding: 'utf8' }).trim();
    console.log(`Нова версія: ${newVersion}`);
    
    // Комітимо зміни
    try {
        execSync('git add package.json package-lock.json', { stdio: 'inherit' });
        execSync(`git commit -m "Auto-update version to ${newVersion} [skip ci]"`, { stdio: 'inherit' });
        execSync('git push origin main', { stdio: 'inherit' });
        
        console.log(`✅ Версія оновлена до ${newVersion} та запушена на GitHub`);
    } catch (error) {
        console.error('Помилка при коміті:', error.message);
        process.exit(1);
    }
}

// Якщо скрипт запущено напряму
if (require.main === module) {
    const changeType = process.argv[2] || 'auto';
    updateVersion(changeType);
}

module.exports = { updateVersion, detectChangeType };
