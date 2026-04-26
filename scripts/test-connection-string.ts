import mongoose from 'mongoose';
import * as dns from 'dns';

const MONGODB_URI = 'mongodb+srv://hellenoid:a8zsCDF2DQcPJC.@cluster0.mgcijwx.mongodb.net/parts-catalog?retryWrites=true&w=majority&appName=Cluster0';

console.log('='.repeat(70));
console.log('🔍 ПЕРЕВІРКА MONGODB CONNECTION STRING');
console.log('='.repeat(70));

// Перевірка формату URI
console.log('\n📋 Перевірка формату URI:');
console.log('  URI:', MONGODB_URI.replace(/:[^:@]+@/, ':****@')); // Приховуємо пароль
console.log('  Довжина:', MONGODB_URI.length, 'символів');
console.log('  Починається з mongodb+srv://:', MONGODB_URI.startsWith('mongodb+srv://'));

// Парсинг URI
const match = MONGODB_URI.match(/mongodb\+srv:\/\/([^:]+):([^@]+)@([^/]+)\/([^?]+)(\?.*)?/);
let hostname: string;
if (match) {
  const [, username, password, host, database, queryString] = match;
  hostname = host;
  console.log('\n✅ URI успішно розпарсено:');
  console.log('  Username:', username);
  console.log('  Password:', password ? '***' + password.slice(-3) : 'не вказано');
  console.log('  Hostname:', hostname);
  console.log('  Database:', database);
  console.log('  Query params:', queryString || 'немає');
} else {
  console.log('\n❌ Помилка: URI не відповідає формату mongodb+srv://');
  process.exit(1);
}

// Перевірка DNS резолюції
console.log('\n🌐 Перевірка DNS резолюції:');
const srvHost = `_mongodb._tcp.${hostname}`;
console.log('  SRV record:', srvHost);

// Встановлюємо альтернативні DNS сервери
const originalServers = dns.getServers();
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1', '1.0.0.1', ...originalServers]);
  console.log('  Використовуємо альтернативні DNS сервери');
} catch (e) {
  console.log('  ⚠️ Не вдалося встановити альтернативні DNS сервери');
}

dns.promises.resolveSrv(srvHost)
  .then((srvRecords) => {
    console.log('  ✅ SRV резолюція успішна:', srvRecords.length, 'записів');
    srvRecords.forEach((record, i) => {
      console.log(`    ${i + 1}. ${record.name}:${record.port} (priority: ${record.priority}, weight: ${record.weight})`);
    });
    
    // Відновлюємо оригінальні DNS сервери
    try {
      dns.setServers(originalServers);
    } catch (e) {
      // Ігноруємо
    }

    // Спроба підключення
    console.log('\n🔌 Спроба підключення до MongoDB...');
    console.log('  Timeout: 15 секунд');

    const opts: mongoose.ConnectOptions = {
      bufferCommands: false,
      serverSelectionTimeoutMS: 15000,
      socketTimeoutMS: 45000,
      family: 4,
      retryWrites: true
    };

    mongoose.set('strictQuery', false);

    mongoose.connect(MONGODB_URI, opts)
      .then(() => {
        console.log('\n✅ ПІДКЛЮЧЕННЯ УСПІШНЕ!');
        console.log('  Database:', mongoose.connection.db?.databaseName);
        console.log('  Ready state:', mongoose.connection.readyState);
        console.log('  Host:', mongoose.connection.host);
        console.log('  Port:', mongoose.connection.port);
        
        // Перевірка колекцій
        if (mongoose.connection.db) {
          mongoose.connection.db.listCollections().toArray()
            .then((collections) => {
              console.log('\n📚 Доступні колекції:', collections.length);
              collections.slice(0, 10).forEach((col) => {
                console.log(`  - ${col.name}`);
              });
              if (collections.length > 10) {
                console.log(`  ... та ще ${collections.length - 10} колекцій`);
              }
              
              mongoose.connection.close();
              console.log('\n✅ Тест завершено успішно!');
              console.log('='.repeat(70));
              process.exit(0);
            })
            .catch((err) => {
              console.error('\n⚠️ Помилка при отриманні списку колекцій:', err.message);
              mongoose.connection.close();
              process.exit(0);
            });
        } else {
          mongoose.connection.close();
          console.log('\n✅ Тест завершено!');
          process.exit(0);
        }
      })
      .catch((error: any) => {
        console.error('\n❌ ПОМИЛКА ПІДКЛЮЧЕННЯ:');
        console.error('  Message:', error.message);
        console.error('  Code:', error.code);
        console.error('  Name:', error.name);
        
        if (error.message.includes('querySrv') || error.code === 'ECONNREFUSED') {
          console.error('\n⚠️ Це може бути проблема з Node.js 24.13.0 та DNS резолюцією');
          console.error('   Спробуйте:');
          console.error('   1. Оновити Node.js до останньої версії');
          console.error('   2. Або відкотитися на Node.js 20.x LTS');
        }
        
        process.exit(1);
      });
  })
  .catch((error: any) => {
    // Відновлюємо оригінальні DNS сервери
    try {
      dns.setServers(originalServers);
    } catch (e) {
      // Ігноруємо
    }
    
    console.error('\n❌ ПОМИЛКА DNS РЕЗОЛЮЦІЇ:');
    console.error('  Message:', error.message);
    console.error('  Code:', error.code);
    console.error('  Це може бути проблема з Node.js 24.13.0 та DNS');
    process.exit(1);
  });

// Timeout для тесту
setTimeout(() => {
  console.error('\n⏱️  Timeout: підключення займає занадто багато часу');
  process.exit(1);
}, 20000);
