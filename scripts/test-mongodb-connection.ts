import mongoose from 'mongoose';
import * as dns from 'dns';

const MONGODB_URI = process.env.MONGODB_URI || process.env.DATABASE_URL || '';

console.log('='.repeat(60));
console.log('🔍 ДІАГНОСТИКА ПІДКЛЮЧЕННЯ ДО MONGODB');
console.log('='.repeat(60));

// Перевірка змінних середовища
console.log('\n📋 Перевірка змінних середовища:');
console.log('  MONGODB_URI exists:', !!process.env.MONGODB_URI);
console.log('  DATABASE_URL exists:', !!process.env.DATABASE_URL);
console.log('  URI length:', MONGODB_URI.length);
console.log('  URI starts with mongodb+srv:', MONGODB_URI.startsWith('mongodb+srv://'));

if (!MONGODB_URI) {
  console.error('\n❌ Помилка: MONGODB_URI або DATABASE_URL не встановлено!');
  console.log('Перевірте файл .env.local');
  process.exit(1);
}

// Перевірка DNS для SRV запитів
if (MONGODB_URI.startsWith('mongodb+srv://')) {
  console.log('\n🌐 Перевірка DNS резолюції:');
  try {
    const match = MONGODB_URI.match(/mongodb\+srv:\/\/[^@]+@([^/]+)/);
    if (match) {
      const hostname = match[1];
      console.log('  Hostname:', hostname);
      
      // Спробуємо резолвити SRV запис
      try {
        const srvHost = `_mongodb._tcp.${hostname}`;
        console.log('  SRV record:', srvHost);
        
        dns.resolveSrv(srvHost, (err, addresses) => {
          if (err) {
            console.error('  ❌ Помилка DNS SRV резолюції:', err.message);
            console.error('  Це може бути проблема з Node.js 24.13.0 та DNS');
          } else {
            console.log('  ✅ SRV резолюція успішна:', addresses.length, 'записів');
            addresses.forEach((addr, i) => {
              console.log(`    ${i + 1}. ${addr.name}:${addr.port} (priority: ${addr.priority}, weight: ${addr.weight})`);
            });
          }
        });
      } catch (e: any) {
        console.error('  ❌ Помилка при резолюції SRV:', e.message);
      }
    }
  } catch (e: any) {
    console.error('  ❌ Помилка при парсингу URI:', e.message);
  }
}

// Спроба підключення
console.log('\n🔌 Спроба підключення до MongoDB...');
console.log('  Timeout: 15 секунд');

const opts: mongoose.ConnectOptions = {
  bufferCommands: false,
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 15000,
  socketTimeoutMS: 45000,
  family: 4,
  retryWrites: true
};

mongoose.set('strictQuery', false);

mongoose.connect(MONGODB_URI, opts)
  .then(() => {
    console.log('\n✅ Підключення успішне!');
    console.log('  Database:', mongoose.connection.db?.databaseName);
    console.log('  Ready state:', mongoose.connection.readyState);
    console.log('  Host:', mongoose.connection.host);
    console.log('  Port:', mongoose.connection.port);
    
    mongoose.connection.close();
    console.log('\n✅ Тест завершено успішно!');
    process.exit(0);
  })
  .catch((error: any) => {
    console.error('\n❌ Помилка підключення:');
    console.error('  Message:', error.message);
    console.error('  Code:', error.code);
    console.error('  Name:', error.name);
    
    if (error.message.includes('querySrv') || error.message.includes('ECONNREFUSED')) {
      console.error('\n⚠️  Це може бути проблема з Node.js 24.13.0 та DNS резолюцією');
      console.error('   Спробуйте:');
      console.error('   1. Оновити Node.js до останньої версії');
      console.error('   2. Або відкотитися на Node.js 20.x LTS');
      console.error('   3. Перевірити налаштування DNS на вашому комп\'ютері');
    }
    
    process.exit(1);
  });

// Timeout для тесту
setTimeout(() => {
  console.error('\n⏱️  Timeout: підключення займає занадто багато часу');
  process.exit(1);
}, 20000);
