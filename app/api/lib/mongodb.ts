import mongoose from 'mongoose';

const DATABASE_URL = process.env.DATABASE_URL!;

if (!DATABASE_URL) {
  throw new Error(
    'Please define the DATABASE_URL environment variable inside .env.local'
  );
}

console.log('Database URL:', DATABASE_URL);

interface Cached {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

let cached: Cached = (global as any).mongoose || { conn: null, promise: null };

if (!(global as any).mongoose) {
  (global as any).mongoose = cached;
}

async function connect() {
  if (cached.conn) {
    console.log('Using cached connection');
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      family: 4,
      retryWrites: true
    };

    console.log('Creating new connection with options:', JSON.stringify(opts));
    
    mongoose.set('strictQuery', false);
    mongoose.set('debug', true);  // Enable debug logging
    
    cached.promise = mongoose.connect(DATABASE_URL, opts)
      .then((mongoose) => {
        console.log('MongoDB connection established');
        if (mongoose.connection.db) {
          console.log('Connected to database:', mongoose.connection.db.databaseName);
        }
        console.log('Connection state:', mongoose.connection.readyState);
        return mongoose;
      })
      .catch((error) => {
        console.error('Failed to connect to MongoDB:', error);
        console.error('Connection state:', mongoose.connection.readyState);
        throw error;
      });
  }

  try {
    cached.conn = await cached.promise;
    console.log('Successfully connected to MongoDB');
    return cached.conn;
  } catch (e) {
    console.error('Error connecting to MongoDB:', e);
    cached.promise = null;
    throw e;
  }
}

export default connect; 