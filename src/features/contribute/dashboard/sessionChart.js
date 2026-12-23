/**
 * The obstruction chart's columns: one per photo up to ten, and ten groups of
 * neighbouring photos past that, so a session of 50 still fits. A group is as tall as
 * its average, since groups can differ by a photo.
 */
export const MAX_CHART_COLUMNS = 10;

const asCount = (n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : 0);

/**
 * The columns, { from, to, value, mean }: photos numbered from 1, `value` the column's
 * total and `mean` that per photo.
 */
export function chartColumns(counts, max = MAX_CHART_COLUMNS) {
  const list = Array.isArray(counts) ? counts.map(asCount) : [];
  if (list.length <= max) return list.map((value, i) => ({ from: i + 1, to: i + 1, value, mean: value }));
  const columns = [];
  for (let i = 0; i < max; i++) {
    const start = Math.floor((i * list.length) / max);
    const end = Math.floor(((i + 1) * list.length) / max);
    const value = list.slice(start, end).reduce((a, b) => a + b, 0);
    columns.push({ from: start + 1, to: end, value, mean: value / (end - start) });
  }
  return columns;
}

/**
 * The chart in words: the total, the photos and the tallest column (the first), or
 * null.
 */
export function chartSummary(counts, columns = chartColumns(counts)) {
  const list = Array.isArray(counts) ? counts.map(asCount) : [];
  const total = list.reduce((a, b) => a + b, 0);
  let peak = null;
  for (const column of columns) if (column.mean > 0 && (!peak || column.mean > peak.mean)) peak = column;
  return { total, photos: list.length, peak };
}
