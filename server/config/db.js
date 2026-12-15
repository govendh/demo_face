import mongoose from 'mongoose';

const dbState = {
  status: 'not_configured',
  transactionsSupported: false,
  lastError: null,
};

function sanitizeDbError(error) {
  if (!error) return 'Unknown database error';
  // Strip any embedded credentials from connection error messages
  return String(error.message || 'Database connection failed').replace(
    /mongodb(\+srv)?:\/\/[^@\s]+@/gi,
    'mongodb$1://***:***@'
  );
}

async function detectReplicaSetSupport() {
  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

export async function connectDB() {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    dbState.status = 'not_configured';
    dbState.transactionsSupported = false;
    dbState.lastError = 'MONGODB_URI environment variable is not set.';
    console.warn(
      '[DB] MONGODB_URI is not configured. Add your MongoDB Atlas connection string to .env or Secrets.'
    );
    return { connected: false, status: dbState.status };
  }

  try {
    dbState.status = 'connecting';
    dbState.lastError = null;

    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });

    dbState.status = 'connected';
    dbState.transactionsSupported = await detectReplicaSetSupport();

    console.log(
      `[DB] Connected to MongoDB (${dbState.transactionsSupported ? 'replica set / transactions ready' : 'standalone — replica set required for transactions'})`
    );

    mongoose.connection.on('disconnected', () => {
      dbState.status = 'disconnected';
      dbState.transactionsSupported = false;
    });

    mongoose.connection.on('reconnected', async () => {
      dbState.status = 'connected';
      dbState.transactionsSupported = await detectReplicaSetSupport();
    });

    return { connected: true, status: dbState.status };
  } catch (error) {
    dbState.status = 'error';
    dbState.transactionsSupported = false;
    dbState.lastError = sanitizeDbError(error);
    console.error(`[DB] Connection error: ${dbState.lastError}`);
    return { connected: false, status: dbState.status, error: dbState.lastError };
  }
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

export function getDatabaseStatus() {
  const connected = isDatabaseConnected();
  return {
    connected,
    state: connected ? 'connected' : dbState.status,
    transactionsSupported: connected ? dbState.transactionsSupported : false,
    message: connected
      ? 'MongoDB connected'
      : dbState.lastError || 'Database not connected',
  };
}
