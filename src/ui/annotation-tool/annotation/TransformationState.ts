import { ReactPictureAnnotation } from "../index";
import { normalizeMark } from "@/util/boxGeometry";
import { IAnnotationState } from "./AnnotationState";
import { DefaultAnnotationState } from "./DefaultAnnotationState";

/**
 * Dragging a resize handle. The transformer knows which one, so this only passes the
 * cursor on.
 */
export default class TransformationState implements IAnnotationState {
  private readonly context: ReactPictureAnnotation;
  constructor(context: ReactPictureAnnotation) {
    this.context = context;
  }

  public onMouseDown = () => undefined;
  public onMouseMove = (positionX: number, positionY: number) => {
    const { currentTransformer } = this.context;
    if (currentTransformer) {
      currentTransformer.onTransformation(positionX, positionY);
    }
  };

  public onMouseUp = () => {
    const { setAnnotationState, shapes, selectedId, onShapeChange } = this.context;

    // Resizing past the opposite edge flips the sign of the width or height.
    // The shape edits the original data object, so normalize that mark in
    // place (both roles).
    const shape = shapes.find((s) => s.getAnnotationData().id === selectedId);
    if (shape) {
      const { mark } = shape.getAnnotationData();
      Object.assign(mark, normalizeMark(mark));
      onShapeChange();
      this.context.notePracticeGeometry(shape.getAnnotationData().id);
    }

    setAnnotationState(new DefaultAnnotationState(this.context));
  };

  public onMouseLeave = () => this.onMouseUp();
}
