import { ReactPictureAnnotation } from "../index";
import { IAnnotationState } from "./AnnotationState";
import { pickJudgeTarget } from "@/features/annotate/obstructionStep";

/**
 * The Obstructions step. The boxes are locked: a press only marks or unmarks the object
 * whose label is under the cursor, else the smallest box there. closePanel leaves this
 * state in place.
 */
export default class JudgingAnnotationState implements IAnnotationState {
  private readonly context: ReactPictureAnnotation;

  constructor(context: ReactPictureAnnotation) {
    this.context = context;
  }

  public onMouseDown = (positionX: number, positionY: number) => {
    // A box's label first: it is drawn over the boxes and often wider than its box
    const labelled = this.context.judgeLabelAt({ x: positionX, y: positionY });
    if (labelled) {
      this.context.toggleObstruction(labelled);
      return;
    }
    const target = pickJudgeTarget(
      this.context.shapes.map((shape) => shape.getAnnotationData()),
      positionX,
      positionY
    );
    if (target) this.context.toggleObstruction(target.id);
  };

  public onMouseMove = () => undefined;
  public onMouseUp = () => undefined;
  public onMouseLeave = () => undefined;
}
