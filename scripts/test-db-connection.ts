import mongoose from 'mongoose';
import * as dns from 'dns';
import dotenv from 'dotenv';
import path from 'path';

// Завантажуємо змінні середовища
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

async function testConnection() {
  const MONGODB_URI = process.env.MONGODB_URI || process.env.DATABASE_URL || '';

  console.log('='.repeat(60));
  console.log('🔍 ДІАГНОСТИКА ПІДКЛЮЧЕННЯ ДО MONGODB');
  console.log('='.repeat(60));

  console.log('\n📋 Перевірка змінних середовища:');
  console.log('  MONGODB_URI:', MONGODB_URI ? `✅ визначено (довжина: ${MONGODB_URI.length})` : '❌ НЕ визначено');
  console.log('  DATABASE_URL:', process.env.DATABASE_URL ? '✅ визначено' : '❌ НЕ визначено');
  console.log('  NODE_ENV:', process.env.NODE_ENV || 'не визначено');

  if (!MONGODB_URI) {
    console.error('\n❌ ПОМИЛКА: MONGODB_URI або DATABASE_URL не визначено!');
    process.exit(1);
  }

  console.log('\n📋 Аналіз URI:');
  console.log('  Тип:', MONGODB_URI.startsWith('mongodb+srv://') ? 'SRV (mongodb+srv://)' : 'Standard (mongodb://)');
  if (MONGODB_URI.startsWith('mongodb+srv://')) {
    const match = MONGODB_URI.match(/mongodb\+srv:\/\/([^:]+):([^@]+)@([^/]+)\/([^?]+)/);
    if (match) {
      const [, username, , hostname, database] = match;
      console.log('  Username:', username);
      console.log('  Hostname:', hostname);
      console.log('  Database:', database);
      
      // Тестуємо DNS резолюцію
      console.log('\n📋 Тестування DNS резолюції:');
      const srvHost = `_mongodb._tcp.${hostname}`;
      console.log('  SRV host:', srvHost);
      
      try {
        const originalServers = dns.getServers();
        console.log('  Поточні DNS сервери:', originalServers);
        
        // Встановлюємо альтернативні DNS
        dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1', '1.0.0.1', ...originalServers]);
        console.log('  ✅ Альтернативні DNS сервери встановлено');
        
        const srvRecords = await dns.promises.resolveSrv(srvHost);
        console.log('  ✅ SRV записи знайдено:', srvRecords.length);
        srvRecords.forEach((record, i) => {
          console.log(`    ${i + 1}. ${record.name}:${record.port} (priority: ${record.priority}, weight: ${record.weight})`);
        });
        
        // Відновлюємо оригінальні DNS
        dns.setServers(originalServers);
      } catch (dnsError: any) {
        console.error('  ❌ Помилка DNS резолюції:', dnsError.message);
        console.error('  Code:', dnsError.code);
      }
    }
  }

  console.log('\n📋 Конвертація SRV URI (якщо потрібно)...');
  
  // Конвертуємо SRV URI в стандартний формат (як в основному коді)
  let connectionUri = MONGODB_URI;
  if (MONGODB_URI.startsWith('mongodb+srv://')) {
    try {
      const match = MONGODB_URI.match(/mongodb\+srv:\/\/([^:]+):([^@]+)@([^/]+)\/([^?]+)(\?.*)?/);
      if (match) {
        const [, username, password, hostname, database, queryString] = match;
        const srvHost = `_mongodb._tcp.${hostname}`;
        
        const originalServers = dns.getServers();
        dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1', '1.0.0.1', ...originalServers]);
        
        const srvRecords = await dns.promises.resolveSrv(srvHost);
        const hosts = srvRecords.map(record => `${record.name}:${record.port}`);
        const hostsString = hosts.join(',');
        
        // Обробляємо query string - видаляємо початковий ? якщо є
        let queryParams = '';
        if (queryString) {
          // Видаляємо початковий ? і додаємо параметри
          const cleanQuery = queryString.startsWith('?') ? queryString.slice(1) : queryString;
          queryParams = `?${cleanQuery}`;
        } else {
          queryParams = '?retryWrites=true&w=majority';
        }
        
        // Додаємо TLS параметри та authSource для MongoDB Atlas
        if (!queryParams.includes('authSource')) {
          queryParams += '&authSource=admin';
        }
        queryParams += '&tls=true&tlsAllowInvalidCertificates=false&directConnection=false';
        
        connectionUri = `mongodb://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${hostsString}/${database}${queryParams}`;
        
        dns.setServers(originalServers);
        console.log('  ✅ URI конвертовано в стандартний формат');
        console.log('  Hosts:', hostsString);
      }
    } catch (e: any) {
      console.error('  ❌ Помилка конвертації:', e.message);
      throw e;
    }
  }

  console.log('\n📋 Спроба підключення до MongoDB...');
  console.log('  Використовується URI тип:', connectionUri.startsWith('mongodb+srv://') ? 'SRV' : 'Standard');

  const opts: mongoose.ConnectOptions = {
    bufferCommands: false,
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    family: 4,
    retryWrites: true,
    tls: connectionUri.startsWith('mongodb://') && !connectionUri.startsWith('mongodb+srv://'),
    tlsAllowInvalidCertificates: false
  };

  try {
    const startTime = Date.now();
    await mongoose.connect(connectionUri, opts);
    const connectionTime = Date.now() - startTime;
    
    console.log('  ✅ Підключення успішне!');
    console.log('  ⏱️  Час підключення:', connectionTime, 'мс');
    console.log('  📊 Database:', mongoose.connection.db?.databaseName);
    console.log('  📊 Host:', mongoose.connection.host);
    console.log('  📊 Port:', mongoose.connection.port);
    console.log('  📊 Ready state:', mongoose.connection.readyState);
    
    // Тестуємо простий запит
    console.log('\n📋 Тестування запиту до БД...');
    const collections = await mongoose.connection.db?.listCollections().toArray();
    console.log('  ✅ Collections знайдено:', collections?.length || 0);
    if (collections && collections.length > 0) {
      console.log('  Collections:', collections.slice(0, 5).map(c => c.name).join(', '));
    }
    
    await mongoose.disconnect();
    console.log('\n✅ Тест завершено успішно!');
    process.exit(0);
  } catch (error: any) {
    console.error('\n❌ ПОМИЛКА ПІДКЛЮЧЕННЯ:');
    console.error('  Message:', error.message);
    console.error('  Name:', error.name);
    console.error('  Code:', error.code);
    if (error.stack) {
      console.error('  Stack:', error.stack.split('\n').slice(0, 5).join('\n'));
    }
    process.exit(1);
  }
}

// Запускаємо тест
testConnection().catch((error) => {
  console.error('❌ Критична помилка:', error);
  process.exit(1);
});
