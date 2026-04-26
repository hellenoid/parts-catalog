const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🔐 Налаштування HTTPS для локальної розробки...\n');

// Отримуємо IP адресу (можна вказати вручну)
const localIP = process.argv[2] || '192.168.0.245';

const certDir = path.join(__dirname, '..', 'certs');
const keyPath = path.join(certDir, 'localhost-key.pem');
const certPath = path.join(certDir, 'localhost.pem');
const caKeyPath = path.join(certDir, 'ca-key.pem');
const caCertPath = path.join(certDir, 'ca.pem');

// Створюємо директорію для сертифікатів
if (!fs.existsSync(certDir)) {
  fs.mkdirSync(certDir, { recursive: true });
}

try {
  // Перевіряємо, чи встановлено mkcert через npm
  execSync('npx mkcert --version', { stdio: 'ignore' });
  console.log('✅ mkcert знайдено\n');
} catch (error) {
  console.error('❌ mkcert не знайдено!');
  console.log('Спробуйте встановити: npm install\n');
  process.exit(1);
}

try {
  // Створюємо CA (якщо ще не створено)
  if (!fs.existsSync(caKeyPath) || !fs.existsSync(caCertPath)) {
    console.log('📜 Створення локального CA...');
    execSync(`npx mkcert create-ca --key "${caKeyPath}" --cert "${caCertPath}"`, {
      stdio: 'inherit',
      cwd: certDir
    });
    console.log('✅ CA створено\n');
  } else {
    console.log('✅ CA вже існує\n');
  }
} catch (error) {
  console.warn('⚠️  Помилка створення CA:', error.message);
  console.log('Продовжуємо...\n');
}

try {
  // Генеруємо сертифікати
  console.log(`🔑 Генерація сертифікатів для localhost, 127.0.0.1, ${localIP}...`);
  
  const domains = `localhost 127.0.0.1 ${localIP}`;
  execSync(`npx mkcert create-cert --ca-key "${caKeyPath}" --ca-cert "${caCertPath}" --key "${keyPath}" --cert "${certPath}" --domains "${domains}"`, {
    stdio: 'inherit',
    cwd: certDir
  });
  
  console.log('\n✅ Сертифікати створено!');
  console.log(`   Key: ${keyPath}`);
  console.log(`   Cert: ${certPath}\n`);
  console.log('🚀 Тепер можна запускати: npm run dev:https\n');
  console.log('⚠️  На мобільному пристрої потрібно буде довірити CA сертифікату!');
  console.log(`   CA сертифікат: ${caCertPath}\n`);
} catch (error) {
  console.error('❌ Помилка генерації сертифікатів:', error.message);
  process.exit(1);
}

