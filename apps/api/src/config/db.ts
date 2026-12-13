import mongoose from 'mongoose';
import { env } from './env';
import { logger } from './logger';

export async function connectDB(uri: string = env.MONGO_URI): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(uri);
  logger.info({ host: conn.connection.host, db: conn.connection.name }, 'Connected to MongoDB');
  return conn;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
