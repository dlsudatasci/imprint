import { IShapeData } from "./Shape";

/**
 * One box on an image.
 *
 *   editable: true   the person drew it, and can move or delete it
 *   editable: false  the model suggested it, and it can only be judged
 *
 * A suggestion's judgment is in `selected` and `isRejected`: neither is unanswered,
 * `selected` means it obstructs, `isRejected` that it does not. For annotators
 * `selected` means kept as a real object, and `obstructs` comes in a later step.
 *
 * `comment` is the label, underscored ("parked_car"). `initialState` is the suggestion
 * as the model gave it, to tell later whether the person changed it.
 */
export interface IAnnotation<T = IShapeData> {
  comment?: string;
  id: string;
  mark: T;
  editable: boolean;
  selected: boolean;
  isRejected?: boolean;
  obstructs?: boolean | null;
  severity?: 1 | 2 | 3 | 4 | 5 | null;
  /** Contributors: on the sidewalk, asked only when Step 1 says there is one. None on Not an object boxes, annotators' boxes or a path-only photo's boxes. */
  onSidewalk?: boolean;
  confidence?: number | null;
  /**
   * The obstruction classifier's proposal, from the image record. A hint on Question 2,
   * never an answer. Absent on drawn boxes.
   */
  proposedObstructs?: boolean;
  obstructionProbability?: number;
  initialState?: { comment?: string; mark: T };
  /** A drawn box: when it was drawn, for numbering on screen only. Not submitted. */
  drawnOrder?: number;
}
