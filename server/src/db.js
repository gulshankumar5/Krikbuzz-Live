import mongoose from 'mongoose';

let memServer = null;

export async function connectDb(uri) {
  if (uri) {
    await mongoose.connect(uri);
    console.log('[DB] Connected to MongoDB');
    return;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('MONGODB_URI is required in production');
  }
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  memServer = await MongoMemoryServer.create();
  await mongoose.connect(memServer.getUri());
  console.log('[DB] Running with local in-memory MongoDB (set MONGODB_URI for Atlas persistence)');
}

export async function disconnectDb() {
  await mongoose.disconnect();
  if (memServer) {
    await memServer.stop();
    memServer = null;
  }
}
