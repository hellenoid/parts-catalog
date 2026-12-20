import mongoose from 'mongoose';
import type { Db } from 'mongodb';
import * as dns from 'dns';

/** Mongoose bundles its own mongodb copy; cast so callers share one Db type. */
function asDb(db: NonNullable<typeof mongoose.connection.db>): Db {
  return db as unknown as Db;
}

const ORIGINAL_MONGODB_URI = process.env.MONGODB_URI || process.env.DATABASE_URL || '';

if (!ORIGINAL_MONGODB_URI) {
  throw new Error('Please define MONGODB_URI or DATABASE_URL environment variable');
}

// Кеш для конвертованого URI
let cachedStandardUri: string | null = null;

/**
 * Конвертує mongodb+srv:// URI в стандартний mongodb:// формат
 * Необхідно для Node.js 24+, який має проблеми з DNS SRV резолюцією
 */
async function convertSrvToStandard(srvUri: string): Promise<string> {
  const match = srvUri.match(/mongodb\+srv:\/\/([^:]+):([^@]+)@([^/]+)\/([^?]+)(\?.*)?/);
  if (!match) {
    throw new Error('Invalid mongodb+srv:// URI format');
  }

  const [, username, password, hostname, database, queryString] = match;
  const srvHost = `_mongodb._tcp.${hostname}`;

  // Встановлюємо альтернативні DNS сервери
  const originalServers = dns.getServers();
  try {
    dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1', '1.0.0.1', ...originalServers]);
  } catch (e) {
    // Ігноруємо помилки встановлення DNS
  }

  // Retry логіка для DNS резолюції (до 3 спроб)
  let srvRecords: dns.SrvRecord[] = [];
  let lastError: Error | null = null;
  const maxRetries = 3;
  const retryDelay = 1000;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      srvRecords = await dns.promises.resolveSrv(srvHost);
      if (srvRecords.length > 0) {
        break;
      }
    } catch (error: any) {
      lastError = error;
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
      }
    }
  }

  // Якщо DNS резолюція не вдалася, використовуємо fallback
  if (srvRecords.length === 0) {
    const fallbackHosts = [
      'ac-vlewxpj-shard-00-00.mgcijwx.mongodb.net:27017',
      'ac-vlewxpj-shard-00-01.mgcijwx.mongodb.net:27017',
      'ac-vlewxpj-shard-00-02.mgcijwx.mongodb.net:27017'
    ];
    const hostsString = fallbackHosts.join(',');

    let queryParams = '';
    if (queryString) {
      const cleanQuery = queryString.startsWith('?') ? queryString.slice(1) : queryString;
      queryParams = `?${cleanQuery}`;
    } else {
      queryParams = '?retryWrites=true&w=majority';
    }

    if (!queryParams.includes('authSource')) {
      queryParams += '&authSource=admin';
    }
    queryParams += '&tls=true&tlsAllowInvalidCertificates=false&directConnection=false';

    const fallbackUri = `mongodb://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${hostsString}/${database}${queryParams}`;

    try {
      dns.setServers(originalServers);
    } catch (e) {
      // Ігноруємо
    }

    return fallbackUri;
  }

  try {
    const hosts = srvRecords.map(record => `${record.name}:${record.port}`);
    const hostsString = hosts.join(',');

    let queryParams = '';
    if (queryString) {
      const cleanQuery = queryString.startsWith('?') ? queryString.slice(1) : queryString;
      queryParams = `?${cleanQuery}`;
    } else {
      queryParams = '?retryWrites=true&w=majority';
    }

    if (!queryParams.includes('authSource')) {
      queryParams += '&authSource=admin';
    }
    queryParams += '&tls=true&tlsAllowInvalidCertificates=false&directConnection=false';

    const standardUri = `mongodb://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${hostsString}/${database}${queryParams}`;

    try {
      dns.setServers(originalServers);
    } catch (e) {
      // Ігноруємо
    }

    return standardUri;
  } catch (error: any) {
    try {
      dns.setServers(originalServers);
    } catch (e) {
      // Ігноруємо
    }
    throw error;
  }
}

interface Cached {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var mongoose: Cached | undefined;
}

let cached: Cached = global.mongoose || { conn: null, promise: null };

if (!global.mongoose) {
  global.mongoose = cached;
}

/**
 * Підключається до MongoDB бази даних
 * Для Node.js 24+ автоматично конвертує mongodb+srv:// в стандартний формат
 */
export async function connectToDatabase(): Promise<Db> {
  // Перевіряємо, чи з'єднання активне та валідне
  if (cached.conn && mongoose.connection.readyState === 1) {
    if (!mongoose.connection.db) {
      throw new Error('Database connection not established');
    }
    return asDb(mongoose.connection.db);
  }

  // Якщо з'єднання в процесі, чекаємо
  if (cached.promise) {
    try {
      cached.conn = await cached.promise;
      if (!mongoose.connection.db) {
        throw new Error('Database connection not established');
      }
      return asDb(mongoose.connection.db);
    } catch (e) {
      // При помилці скидаємо кеш і пробуємо знову
      cached.promise = null;
      cached.conn = null;
    }
  }

  let connectionUri = ORIGINAL_MONGODB_URI;
  if (ORIGINAL_MONGODB_URI.startsWith('mongodb+srv://')) {
    try {
      connectionUri = await convertSrvToStandard(ORIGINAL_MONGODB_URI);
    } catch (e: any) {
      throw new Error(`Failed to convert SRV URI to standard format: ${e.message}`);
    }
  }

  const opts: mongoose.ConnectOptions = {
    bufferCommands: false,
    maxPoolSize: 10, // Зменшено з 16 до 10 для FREE плану MongoDB Atlas (ліміт 500 з'єднань)
    minPoolSize: 0, // Зменшено з 1 до 0 - не тримати зайві з'єднання
    maxIdleTimeMS: 10000, // Зменшено з 30000 до 10000 - швидше закривати неактивні з'єднання
    serverSelectionTimeoutMS: 15000, // Зменшено з 30000 до 15000
    connectTimeoutMS: 15000, // Зменшено з 30000 до 15000
    socketTimeoutMS: 300000, // залишаємо для великих експортів (XML/CSV)
    family: 4,
    retryWrites: true,
    tls: connectionUri.startsWith('mongodb://') && !connectionUri.startsWith('mongodb+srv://'),
    tlsAllowInvalidCertificates: false
  };

  mongoose.set('strictQuery', false);

  // Якщо є старе з'єднання, закриваємо його перед новим підключенням
  if (mongoose.connection.readyState !== 0) {
    try {
      console.log('[MongoDB] Disconnecting old connection before reconnect...');
      await mongoose.disconnect();
    } catch (e) {
      // Ігноруємо помилки закриття
    }
  }

  cached.promise = mongoose.connect(connectionUri, opts)
    .then((mongoose) => {
      return mongoose;
    })
    .catch((error) => {
      throw error;
    });

  try {
    cached.conn = await cached.promise;

    if (!mongoose.connection.db) {
      throw new Error('Database connection not established');
    }

    // Логуємо успішне підключення
    if (mongoose.connection.readyState === 1) {
      console.log('[MongoDB] Connected successfully');
    }

    return asDb(mongoose.connection.db);
  } catch (e: any) {
    cached.promise = null;
    cached.conn = null;

    // Скидаємо кеш конвертованого URI при помилках підключення
    if (ORIGINAL_MONGODB_URI.startsWith('mongodb+srv://')) {
      cachedStandardUri = null;
    }

    // Обробка SSL/TLS помилок MongoDB
    if (e.message?.includes('SSL') || e.message?.includes('ssl') || e.message?.includes('TLS') || e.message?.includes('tls')) {
      console.error('[MongoDB] SSL/TLS error:', e.message);
      throw new Error('Помилка SSL/TLS з\'єднання з базою даних. Спробуйте пізніше.');
    }

    // Обробка помилок ReplicaSet
    if (e.message?.includes('ReplicaSetNoPrimary') || e.name === 'MongooseServerSelectionError') {
      console.error('[MongoDB] Server Selection Error:', e.message);
      throw new Error('Помилка підключення до сервера бази даних. Спробуйте пізніше.');
    }

    // Обробка помилки перевищення ліміту з'єднань
    if (e.message?.includes('connection') || e.message?.includes('Connection')) {
      console.error('[MongoDB] Connection error:', e.message);
      throw new Error('Перевищено ліміт з\'єднань з базою даних. Зачекайте або оновіть сторінку.');
    }

    throw e;
  }
}

export const connect = connectToDatabase;

async function connectDB() {
  await connectToDatabase();
}

export default connectDB;

/**
 * Видаляє hashes синхронізації для вказаних ключів. Наступний sync
 * побачить відсутність hash і перезапише ці записи даними з Google Sheets —
 * таблиця залишається джерелом істини для редагованих у каталозі товарів.
 */
export async function invalidateSyncHashes(
  db: Db,
  collectionName: string,
  identifierKey: string,
  keys: (string | null | undefined)[]
): Promise<void> {
  const validKeys = keys.filter((k): k is string => typeof k === 'string' && k.length > 0);
  if (validKeys.length === 0) return;
  try {
    await db.collection(`${collectionName}SyncHashes`).deleteMany({
      [identifierKey]: { $in: validKeys },
    });
  } catch (error) {
    console.error('[SYNC-HASH] Failed to invalidate hashes:', error);
  }
}
