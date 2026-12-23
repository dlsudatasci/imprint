/**
 * One way of handling the canvas's mouse events. The tool swaps between six:
 *
 *   Default         idle. A press grabs a box or a handle, or starts a new box
 *   Creating        dragging out a new box
 *   Dragging        moving a box
 *   Transformation  dragging a resize handle
 *   Judging         the Obstructions step: a press marks or unmarks a box
 *   Sidewalk        the Sidewalk step: presses outline the walking space
 *
 * A mouse-up, or leaving the canvas, ends the gesture. Creating, Dragging and
 * Transformation then go back to Default.
 */
export interface IAnnotationState {
  onMouseDown: (positionX: number, positionY: number) => void;
  onMouseMove: (positionX: number, positionY: number) => void;
  onMouseLeave: () => void;
  onMouseUp: () => void;
}
