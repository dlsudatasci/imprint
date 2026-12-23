/** Title-cases an underscored label: "fire_hydrant" → "Fire Hydrant". */
export function formatLabel(comment) {
  if (!comment || comment === "---") return null;
  if (comment === "not_an_object") return "Not an object";
  return comment
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Numbered labels, so objects of one category can be told apart ("Tree #1", "Tree #2").
 * Always numbered, except a lone Not an object box. A box with no label gets null. The
 * numbers follow the order given.
 *
 * @param {Array<{id: string, comment?: string}>} annotations
 * @returns {Map<string, string|null>} id → display label
 */
export function buildDisplayLabels(annotations) {
  const counts = {};
  for (const ann of annotations) {
    const cat = ann.comment;
    if (cat && cat !== "---") {
      counts[cat] = (counts[cat] || 0) + 1;
    }
  }

  const counters = {};
  const labels = new Map();

  for (const ann of annotations) {
    const cat = ann.comment;
    if (!cat || cat === "---") {
      labels.set(ann.id, null);
      continue;
    }

    const titleCased = formatLabel(cat);

    if (cat !== "not_an_object" || counts[cat] > 1) {
      counters[cat] = (counters[cat] || 0) + 1;
      labels.set(ann.id, `${titleCased} #${counters[cat]}`);
    } else {
      labels.set(ann.id, titleCased);
    }
  }

  return labels;
}

/**
 * Order of appearance: the model's suggestions in its own order, then the drawn boxes
 * in the order they were drawn (drawnOrder). Suggestion ids are compared as numbers, so
 * "pred-2" comes before "pred-10". A drawn box with no drawnOrder, restored from the
 * server, comes last.
 */
export function compareAppearance(a, b) {
  const aDrawn = a?.editable === true;
  const bDrawn = b?.editable === true;
  if (aDrawn !== bDrawn) return aDrawn ? 1 : -1;
  if (aDrawn) {
    const aOrder = Number.isFinite(a.drawnOrder) ? a.drawnOrder : Infinity;
    const bOrder = Number.isFinite(b.drawnOrder) ? b.drawnOrder : Infinity;
    if (aOrder !== bOrder) return aOrder < bOrder ? -1 : 1;
  }
  return String(a?.id).localeCompare(String(b?.id), "en", { numeric: true });
}

/** A copy of the boxes in order of appearance. Never reorders its input. */
export function orderOfAppearance(annotations) {
  return [...(annotations || [])].sort(compareAppearance);
}

/**
 * The labels numbered in order of appearance, for the photo and the lists alike. The
 * canvas's own order changes on every click, so it cannot be used.
 *
 * @param {Array<{id: string, comment?: string, editable?: boolean, drawnOrder?: number}>} annotations
 * @returns {Map<string, string|null>} id → display label
 */
export function buildDisplayLabelsInOrder(annotations) {
  return buildDisplayLabels(orderOfAppearance(annotations));
}
