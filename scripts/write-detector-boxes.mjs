/**
 * Writes the trained detector's boxes onto every image a contributor can be served, once,
 * before the first contributor and before set-tau.mjs. The suggestions an image had are
 * kept in step3AnnotationList. The input file and every check are in
 * src/util/validators/detectorBoxes.mjs. If one check fails, nothing is written.
 *
 * It refuses to write while any session had activity in the last 12 hours, as
 * update-predictions.mjs does. Older ones are left open, and the site loads their photos
 * again. A second run changes nothing.
 *
 * Without --apply it only checks and reports.
 *
 * Options:
 *   --input <file>     Path to the detector boxes JSON (required)
 *   --apply            Write the boxes
 *   --skip-answered    Leave images a contributor has answered as they are and count them
 *                      (on a test server only, never production)
 *
 * Usage:
 *   node --env-file=.env scripts/write-detector-boxes.mjs --input s1_detector_boxes.json
 *   node --env-file=.env scripts/write-detector-boxes.mjs --input s1_detector_boxes.json --apply
 */
import { MongoClient } from "mongodb";
import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import {
  validateDetectorBoxesFile,
  readDetectorBoxesState,
  planDetectorBoxes,
  runDetectorBoxes,
  tauReminder,
} from "../src/util/validators/detectorBoxes.mjs";
import { readTauSetting } from "../src/util/validators/tauSetting.mjs";

const { values } = parseArgs({
  options: {
    input: { type: "string" },
    apply: { type: "boolean", default: false },
    "skip-answered": { type: "boolean", default: false },
  },
});

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB;

if (!uri || !dbName) {
  console.error("MONGODB_URI and MONGODB_DB must be set. Try: node --env-file=.env scripts/write-detector-boxes.mjs --input s1_detector_boxes.json");
  process.exit(1);
}

if (!values.input) {
  console.error("--input <file> is required. Point it at the JSON file from scripts/phase6_s1_file.py.");
  process.exit(1);
}

let data;
try {
  data = JSON.parse(await readFile(values.input, "utf-8"));
} catch (err) {
  console.error(`Cannot read ${values.input}: ${err.message}`);
  process.exit(1);
}

function printProblems(problems, what) {
  console.error(`${what} ${problems.length} problem(s). Nothing was written.`);
  for (const p of problems.slice(0, 30)) console.error(`  - ${p}`);
  if (problems.length > 30) console.error(`  ... and ${problems.length - 30} more`);
}

const fileProblems = validateDetectorBoxesFile(data);
if (fileProblems.length > 0) {
  printProblems(fileProblems, "The file has");
  process.exit(1);
}

console.log(`File checked: ${data.images.length} image(s) from ${data.detectorVersion}, model version ${data.modelVersion}, tau ${data.tau}, storage floor ${data.storageFloor}`);

const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db(dbName);
  console.log(`Connected to ${dbName}\n`);

  const { images, answeredImageIDs } = await readDetectorBoxesState(db, data);
  const { problems, updates, counts } = planDetectorBoxes(data, images, answeredImageIDs, {
    skipAnswered: values["skip-answered"],
  });
  let sessionsLine = null;

  if (problems.length > 0) {
    printProblems(problems, "Found");
    process.exitCode = 1;
  } else {
    // The sessions are counted just before writing, and any in use refuses it
    const run = await runDetectorBoxes(db, { data, updates, counts }, { apply: values.apply });
    sessionsLine = run.sessionsLine;
    console.log(`  ${run.sessionsLine}`);
    if (run.refused) {
      console.error(`  ✗ ${run.message}`);
      process.exitCode = 1;
    } else {
      if (run.message) console.warn(`  ! ${run.message}`);
      if (!run.written) {
        console.log("  (no --apply, nothing written)");
      } else {
        if (updates.length > 0) console.log(`  ✓ ${run.modified} image(s) written, ${run.suggestionsWritten} suggestion(s)`);
        if (run.unchanged > 0) {
          // An image changed between the read and the write: left as it was
          console.error(`  ✗ ${run.unchanged} image(s) changed while the write ran and were left alone. Run the same file again.`);
          process.exitCode = 1;
        }
        console.log(run.logged ? "  ✓ Logged DETECTOR_BOXES_WRITTEN to telemetry_logs" : "  Nothing to write, so nothing was logged");
      }
    }
  }

  const tau = tauReminder(await readTauSetting(db), data);

  console.log("\n  Summary:");
  console.log(`    Detector: ${data.detectorVersion}, segmenter: ${data.segmenterVersion}`);
  console.log(`    Model version to write: ${data.modelVersion}`);
  console.log(`    Images in file: ${counts.imagesInFile}`);
  for (const [pool, n] of Object.entries(counts.imagesInFileByPoolStatus)) console.log(`      ${pool}: ${n}`);
  console.log("    Current model versions:");
  for (const [version, n] of Object.entries(counts.currentModelVersions)) console.log(`      ${version}: ${n}`);
  console.log(`    Images to write: ${counts.imagesToWrite}`);
  console.log(`    Suggestions to write: ${counts.suggestionsToWrite}`);
  console.log(`    Suggestions at or above the file's tau (${data.tau}): ${counts.suggestionsAtOrAboveTau}`);
  console.log(`    Skipped (already ${data.detectorVersion}): ${counts.imagesSkippedAlreadyWritten}`);
  console.log(`    Skipped (answered by a contributor): ${counts.imagesSkippedAnswered}`);
  console.log(`    Served or reserve images not in the file: ${counts.poolImagesNotInFile}`);
  console.log(`    Sessions: ${sessionsLine ?? "not counted"}`);
  console.log(`    Tau setting: ${tau.value}${tau.isDefault ? " (default)" : ` for ${tau.modelVersion ?? "no model version"}`}`);
  if (tau.message) console.log(`\n  ! ${tau.message}`);
} catch (err) {
  console.error("Error:", err.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
