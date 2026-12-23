/**
 * Adds three sample accounts and the tutorial's photos to a new local install
 * (src/util/sampleData.mjs), so every part of the site can be tried at once.
 *
 * Only for a site on your own computer: the password is in the README. It adds
 * accounts only when there are none and photos only when there are none, so it
 * never changes a database in use.
 *
 * Usage:  SAMPLE_PASSWORD=... node --env-file=.env scripts/load-samples.mjs
 */
import bcrypt from "bcryptjs";
import { MongoClient } from "mongodb";
import { SAMPLE_ACCOUNTS, sampleImages, sampleUsers } from "../src/util/sampleData.mjs";

const { MONGODB_URI: uri, MONGODB_DB: dbName, SAMPLE_PASSWORD: password } = process.env;
if (!uri || !dbName || !password) {
  console.error("MONGODB_URI, MONGODB_DB and SAMPLE_PASSWORD must be set.");
  process.exit(1);
}

const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db(dbName);

  if (await db.collection("users").findOne({}, { projection: { _id: 1 } })) {
    console.log("There are accounts already, so no sample accounts were added.");
  } else {
    await db.collection("users").insertMany(sampleUsers(await bcrypt.hash(password, 10)));
    console.log(`Sample accounts added: ${SAMPLE_ACCOUNTS.map((a) => a.username).join(", ")}.`);
  }

  if (await db.collection("Image").findOne({}, { projection: { _id: 1 } })) {
    console.log("There are photos already, so no sample photos were added.");
  } else {
    const { insertedCount } = await db.collection("Image").insertMany(sampleImages());
    console.log(`${insertedCount} sample photo records added.`);
  }
} catch (err) {
  console.error("Could not add the sample data:", err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
