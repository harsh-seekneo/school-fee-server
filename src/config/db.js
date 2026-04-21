import mongoose from 'mongoose';
import env from './env.js';

async function connectDb() {
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is missing in environment variables');
  }

  await mongoose.connect(env.mongodbUri, {
    autoIndex: env.nodeEnv !== 'production'
  });

  console.log('MongoDB connected');
}

export default connectDb;