import { MongoClient } from "mongodb";

/** Read on the first connection, not on import: the production build imports every route and has no database. */
function settings() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB;
  if (!uri || !dbName) {
    throw new Error("Please set MONGODB_URI and MONGODB_DB (see .env.example)");
  }
  return { uri, dbName };
}

// One client for the whole server process. This holds the promise, not the client, so
// requests at the same time on a cold start all wait for one connection.
let cachedPromise = global.mongoConnection || null;

/**
 * The shared client and database, connecting on first use, so an unreachable database
 * does not stop the server from starting. A failed connection is not kept, and the next
 * call tries again.
 */
export async function connectToDatabase() {
  if (!cachedPromise) {
    const { uri, dbName } = settings();
    const client = new MongoClient(uri);

    cachedPromise = client
      .connect()
      .then(() => ({ client, db: client.db(dbName) }))
      .catch((err) => {
        // A refused DNS lookup or an unreachable cluster must not poison the
        // cache — drop it so the next request gets a fresh attempt rather than
        // replaying this rejection for the life of the process.
        cachedPromise = null;
        if (process.env.NODE_ENV === "development") global.mongoConnection = null;
        throw err;
      });

    // Hot reload throws away module state, so in development the connection is also
    // kept on `global`. Otherwise every saved file would open another one.
    if (process.env.NODE_ENV === "development") {
      global.mongoConnection = cachedPromise;
    }
  }

  return cachedPromise;
}