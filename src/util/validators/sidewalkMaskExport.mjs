import { pseudonymize } from "./retrainingExport.mjs";

/**
 * Rows for `scripts/export-data.mjs --masks`. No "@/" imports, since the script loads
 * this with plain Node.
 *
 *   rows            outlines on model-development images, for training and evaluation
 *   agreementRows   outlines on the reference images flagged sidewalkAgreement: true, for
 *                   agreement between annotators only, never for training
 *
 * The polygons are as stored, in the photo's own pixels. letterbox maps them to the
 * model's 640 by 640 copy. An outline on any other reference image should not exist,
 * and is counted and left out.
 */
function isoDate(value) {
  if (value == null) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function buildSidewalkMaskRows({ annotations, imageMap }) {
  const summary = {
    rows: 0,
    noSidewalkRows: 0,
    agreementRows: 0,
    agreementNoSidewalkRows: 0,
    excludedReference: 0,
    excludedMissingImage: 0,
  };
  const rows = [];
  const agreementRows = [];

  for (const ann of annotations || []) {
    if (ann?.source !== "annotator" || ann.status !== "completed" || ann.sidewalkMask == null) continue;

    const img = imageMap.get(ann.imageID);
    if (!img) {
      summary.excludedMissingImage++;
      continue;
    }
    const agreement = img.isReference === true && img.sidewalkAgreement === true;
    if (img.isReference && !agreement) {
      summary.excludedReference++;
      continue;
    }

    const noSidewalk = ann.sidewalkMask.noSidewalk === true;
    const row = {
      imageID: ann.imageID,
      imageName: img.imageName ?? null,
      source: ann.source,
      city: img.city ?? ann.city ?? null,
      width: img.width ?? null,
      height: img.height ?? null,
      letterbox: img.letterbox ?? null,
      pseudoUserId: pseudonymize(ann.userId),
      date: isoDate(ann.date),
      noSidewalk,
      polygons: ann.sidewalkMask.polygons ?? [],
    };

    if (agreement) {
      agreementRows.push(row);
      summary.agreementRows++;
      if (noSidewalk) summary.agreementNoSidewalkRows++;
    } else {
      rows.push(row);
      summary.rows++;
      if (noSidewalk) summary.noSidewalkRows++;
    }
  }

  return { rows, agreementRows, summary };
}

/** One JSON object per line. */
export function toJsonl(rows) {
  return rows.map((row) => JSON.stringify(row)).join("\n") + (rows.length ? "\n" : "");
}
