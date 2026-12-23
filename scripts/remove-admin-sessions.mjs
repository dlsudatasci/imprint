/**
 * Removes an admin account's own annotation sessions and everything they recorded, and
 * keeps the account. Admins can no longer start a session, but one from before that, or
 * from before the account became an admin, counts as a contributor's.
 *
 * It removes the account's annotations, sessions, session events and questionnaire
 * answers, and puts each photo's annotationCount and the account's own total back. The
 * admin's other actions stay in the log.
 *
 * Only for an account whose role is admin: delete anyone else in the Accounts tab.
 * Without --apply it only counts. After --apply it counts again, and all should be 0.
 *
 * Usage:
 *   node --env-file=.env scripts/remove-admin-sessions.mjs --username <name>
 *   node --env-file=.env scripts/remove-admin-sessions.mjs --username <name> --apply
 */
import { MongoClient, ObjectId } from "mongodb";
import { parseArgs } from "node:util";
import {
  SESSION_EVENTS, SESSION_ACTIVITY_TAGS, ownedFilter, annotationCountReversal, decrementCount,
} from "../src/util/validators/sessionCleanup.mjs";

const { values } = parseArgs({
  options: {
    username: { type: "string" },
    apply: { type: "boolean", default: false },
  },
});

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB;

if (!uri || !dbName) {
  console.error("MONGODB_URI and MONGODB_DB must be set. Try: node --env-file=.env scripts/remove-admin-sessions.mjs --username <name>");
  process.exit(1);
}
if (!values.username) {
  console.error("Usage: node --env-file=.env scripts/remove-admin-sessions.mjs --username <name> [--apply]");
  process.exit(1);
}

const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db(dbName);

  const user = await db.collection("users").findOne({ username: values.username }, { projection: { _id: 1, username: 1, role: 1 } });
  if (!user) {
    console.error(`No account with the username "${values.username}".`);
    process.exit(1);
  }
  if (user.role !== "admin") {
    console.error(`"${user.username}" is not an admin (role: ${user.role ?? "user"}). Delete other accounts from the admin Accounts tab.`);
    process.exit(1);
  }

  const owned = ownedFilter(user, ObjectId);
  const id = String(user._id);
  const filters = {
    annotations: owned,
    sessions: owned,
    telemetry_logs: { $and: [owned, { event: { $in: [...SESSION_EVENTS] } }] },
    nasa_tlx: owned,
    exit_surveys: owned,
  };
  const referenceFilter = { "referenceGroundTruth.userId": { $in: [id, new ObjectId(id)] } };

  const count = async () => {
    const counts = {};
    for (const [name, filter] of Object.entries(filters)) counts[name] = await db.collection(name).countDocuments(filter);
    counts.referenceImages = await db.collection("Image").countDocuments(referenceFilter);
    return counts;
  };

  console.log(`Connected to ${dbName}. Account "${user.username}" (admin)${values.apply ? "" : ", counting only: add --apply to remove"}\n`);
  const before = await count();
  for (const [name, n] of Object.entries(before)) console.log(`  ${name.padEnd(16)} ${n}`);

  const sessions = await db.collection("sessions").find(owned, { projection: { status: 1, imageIDs: 1, completedImageIDs: 1 } }).toArray();
  const { byId, byImageID } = annotationCountReversal(sessions);
  const countOps = [
    ...byId.map(([value, n]) => decrementCount({ _id: value }, n)),
    ...byImageID.map(([value, n]) => decrementCount({ imageID: value }, n)),
  ];
  console.log(`  ${"annotationCount".padEnd(16)} ${countOps.length} photos to take back what these sessions added`);

  if (!values.apply) {
    console.log("\nNothing was changed.");
  } else {
    // The counts first, while the sessions that say what was added still exist
    if (countOps.length > 0) await db.collection("Image").bulkWrite(countOps, { ordered: false });
    await db.collection("Image").updateMany(referenceFilter, { $pull: { referenceGroundTruth: { userId: { $in: [id, new ObjectId(id)] } } } });
    for (const [name, filter] of Object.entries(filters)) await db.collection(name).deleteMany(filter);
    await db.collection("users").updateOne(
      { _id: user._id },
      { $set: { totalAnnotations: 0 }, $pull: { activities: { tag: { $in: [...SESSION_ACTIVITY_TAGS] } } } }
    );

    const after = await count();
    const left = Object.values(after).reduce((a, b) => a + b, 0);
    console.log(left === 0 ? "\n✓ Removed. Nothing of these sessions is left." : `\nSome records remain: ${JSON.stringify(after)}`);
    if (left !== 0) process.exitCode = 1;
  }
} catch (err) {
  console.error("Error:", err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
