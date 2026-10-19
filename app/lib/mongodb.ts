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
  if (cachedStandardUri) {
    return cachedStandardUri;
  }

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
    cachedStandardUri = fallbackUri;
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
    cachedStandardUri = standardUri;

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
  if (cached.conn) {
    if (!mongoose.connection.db) {
      throw new Error('Database connection not established');
    }
    return asDb(mongoose.connection.db);
  }

  // Важливо: promise ставимо синхронно, ДО будь-якого await (SRV DNS),
  // інакше паралельні запити викликають mongoose.connect з різними URI.
  if (!cached.promise) {
    cached.promise = (async () => {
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
        maxPoolSize: 16,
        serverSelectionTimeoutMS: 30000,
        connectTimeoutMS: 30000,
        socketTimeoutMS: 300000, // XML/CSV експорт великих каталогів
        family: 4,
        retryWrites: true,
        tls: connectionUri.startsWith('mongodb://') && !connectionUri.startsWith('mongodb+srv://'),
        tlsAllowInvalidCertificates: false,
      };

      mongoose.set('strictQuery', false);

      // Якщо вже підключені (HMR / гонка) — не викликаємо connect повторно
      if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
        return mongoose;
      }

      return mongoose.connect(connectionUri, opts);
    })().catch((error) => {
      cached.promise = null;
      throw error;
    });
  }

  try {
    cached.conn = await cached.promise;
    if (!mongoose.connection.db) {
      throw new Error('Database connection not established');
    }
    return asDb(mongoose.connection.db);
  } catch (e: any) {
    cached.promise = null;
    cached.conn = null;
    throw e;
  }
}

export const connect = connectToDatabase;

async function connectDB() {
  await connectToDatabase();
}

export default connectDB;
