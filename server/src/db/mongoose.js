import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export async function connectDatabase() {
  if (!env.MONGODB_URI) {
    logger.warn('MONGODB_URI is not set. Using in-memory state with file logs.');
    return false;
  }

  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000
    });
    logger.info('MongoDB connected');
    return true;
  } catch (error) {
    logger.error('MongoDB connection failed. Continuing without MongoDB.', {
      error: error.message
    });
    return false;
  }
}

export function isMongoReady() {
  return mongoose.connection.readyState === 1;
}
