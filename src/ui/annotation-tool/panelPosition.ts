/** The floating panel's width, the panel card's own (`w-[280px]`). */
export const PANEL_WIDTH = 280;
export const PANEL_MARGIN = 10;
export const PANEL_ROOM_BELOW = 220;

/**
 * Where the floating panel goes, in the photo's px: right of the box, or left of it
 * when only that fits. When neither does, it takes the side with more room. Never
 * outside the photo, where the frame would cut it off, and at least PANEL_ROOM_BELOW px
 * above its bottom.
 *
 * `photo.left` is where the photo starts, for one narrower than the frame.
 */
export function panelPosition(
  box: { x: number; y: number; width: number },
  photo: { width: number; height: number; left?: number },
  margin: number = PANEL_MARGIN
) {
  const start = photo.left ?? 0;
  const end = start + photo.width;
  const right = box.x + box.width + margin;
  const left = box.x - PANEL_WIDTH - margin;
  const fitsRight = right + PANEL_WIDTH <= end;
  const fitsLeft = left >= start;
  const roomRight = end - (box.x + box.width);
  const roomLeft = box.x - start;
  const side = fitsRight ? right : fitsLeft ? left : roomRight >= roomLeft ? right : left;
  // From the photo's left edge to the last place the whole panel fits (its left edge when it is narrower)
  const clamped = Math.min(Math.max(side, start), Math.max(start, end - PANEL_WIDTH));
  return { left: clamped, top: Math.max(0, Math.min(box.y, photo.height - PANEL_ROOM_BELOW)) };
}

/**
 * The panel's top once its real height is known: moved up just enough to end at the
 * photo's bottom, and never above its top. In the photo's px.
 */
export function fitPanelTop(top: number, panelHeight: number, photoHeight: number) {
  return Math.max(0, Math.min(top, photoHeight - panelHeight));
}

/**
 * The panel's top kept clear of the zoom buttons. `corner` is their area, everything
 * right of `left` and above `bottom`, or null. The panel goes just below it, unless it
 * would then run past the photo's bottom.
 */
export function clearOfCorner(
  position: { left: number; top: number },
  corner: { left: number; bottom: number } | null,
  panelHeight = 0,
  photoHeight = Infinity
) {
  if (!corner) return position.top;
  const under = position.left + PANEL_WIDTH > corner.left && position.top < corner.bottom;
  if (!under || corner.bottom + panelHeight > photoHeight) return position.top;
  return corner.bottom;
}
