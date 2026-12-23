import { IShape, IShapeBase, boxStrokeColor } from "./Shape";
import { pickCorner, markCorners, TOUCH_HANDLE_HIT_PX, TOUCH_HANDLE_DOT_PX } from "./touchGeometry";

/** The mouse's round handles, CSS px: a 6 px dot, grabbed within 7 px of its centre. */
export const MOUSE_HANDLE_DOT_PX = 6;
export const MOUSE_HANDLE_HIT_PX = 7;

/** "mouse": eight round handles. "touch": four round corner handles. */
export type TransformerMode = "mouse" | "touch";

export interface ITransformer {
  /** "mouse" or "touch" handles */
  mode?: TransformerMode;
  /** Touch mode: the corner handle a point (image px) is on, or null */
  touchCornerAt?: (positionX: number, positionY: number) => 0 | 1 | 2 | 3 | null;
  /** The handle being dragged, where it is now (image px), or null */
  activeHandlePoint?: () => { x: number; y: number } | null;
  checkBoundary: (positionX: number, positionY: number) => boolean;
  startTransformation: (positionX: number, positionY: number) => void;
  onTransformation: (positionX: number, positionY: number) => void;
  paint: (
    canvas2D: CanvasRenderingContext2D,
    calculateTruePosition: (shapeData: IShapeBase) => IShapeBase,
    scale: number
  ) => void;
}

/**
 * The drag handles around a selected box: eight for the mouse, four at the corners for
 * touch. Their positions are worked out from the box on every read, so they follow it.
 * A rejected box has none, since it cannot move.
 *
 * A top or left handle moves the box's origin, so it must also change the width or
 * height, or the opposite edge drifts.
 */
export default class Transformer implements ITransformer {
  private readonly shape: IShape;
  private currentNodeCenterIndex: number;
  private scale: number;
  public readonly mode: TransformerMode;
  // Stage px to CSS px, so touch handles keep their size on screen
  private canvasScale: number;

  // Half the side of the square a mouse handle is grabbed in, image px. Divided by the
  // scale, so the handles keep their size on screen at any zoom.
  private get mouseReach() {
    return MOUSE_HANDLE_HIT_PX / (this.scale * this.canvasScale);
  }

  constructor(shape: IShape, scale: number, mode: TransformerMode = "mouse", canvasScale = 1) {
    this.shape = shape;
    this.scale = scale;
    this.mode = mode;
    this.canvasScale = canvasScale > 0 ? canvasScale : 1;
  }

  /** The touch handle a point (image px) is on: 0 to 3 from top-left clockwise, or null. */
  public touchCornerAt = (positionX: number, positionY: number) => {
    if (this.mode !== "touch" || this.shape.getAnnotationData().isRejected) return null;
    const reach = TOUCH_HANDLE_HIT_PX / (this.scale * this.canvasScale);
    return pickCorner(this.shape.getAnnotationData().mark, { x: positionX, y: positionY }, reach);
  };

  public checkBoundary = (positionX: number, positionY: number) => {
    if (this.mode === "touch") return this.touchCornerAt(positionX, positionY) !== null;
    const currentCenterIndex = this.getCenterIndexByCursor(
      positionX,
      positionY
    );
    return currentCenterIndex >= 0;
  };

  public startTransformation = (positionX: number, positionY: number) => {
    if (this.mode === "touch") {
      // The four corners in the eight-handle table: top-left, top-right, bottom-right, bottom-left
      const corner = this.touchCornerAt(positionX, positionY);
      this.currentNodeCenterIndex = corner === null ? -1 : [0, 2, 7, 5][corner];
      return;
    }
    this.currentNodeCenterIndex = this.getCenterIndexByCursor(
      positionX,
      positionY
    );
  };

  /** Where the dragged handle is now, image px, for the magnifier. Null when none is. */
  public activeHandlePoint = () => {
    const handle = this.getAllCentersTable()[this.currentNodeCenterIndex];
    return handle ? { x: handle.x, y: handle.y } : null;
  };

  public onTransformation = (positionX: number, positionY: number) => {
    const currentCentersTable = this.getAllCentersTable();
    if (!currentCentersTable[this.currentNodeCenterIndex]) return;
    currentCentersTable[this.currentNodeCenterIndex].adjust(
      positionX,
      positionY
    );
  };

  public paint = (
    canvas2D: CanvasRenderingContext2D,
    calculateTruePosition: (shapeData: IShapeBase) => IShapeBase,
    scale: number
  ) => {
    this.scale = scale;
    if (this.mode === "touch") {
      this.paintTouchHandles(canvas2D, calculateTruePosition);
      return;
    }

    this.paintRoundHandles(canvas2D, calculateTruePosition, this.getAllCentersTable(), MOUSE_HANDLE_DOT_PX);
  };

  /** Four round corner handles, unless the box is rejected. */
  private paintTouchHandles = (
    canvas2D: CanvasRenderingContext2D,
    calculateTruePosition: (shapeData: IShapeBase) => IShapeBase
  ) => {
    if (this.shape.getAnnotationData().isRejected) return;
    this.paintRoundHandles(canvas2D, calculateTruePosition, markCorners(this.shape.getAnnotationData().mark), TOUCH_HANDLE_DOT_PX);
  };

  /** Round handles at `points` (image px): white, ringed in the box's colour, with a soft shadow. `dotPx` is the radius in CSS px. */
  private paintRoundHandles = (
    canvas2D: CanvasRenderingContext2D,
    calculateTruePosition: (shapeData: IShapeBase) => IShapeBase,
    points: Array<{ x: number; y: number }>,
    dotPx: number
  ) => {
    const data = this.shape.getAnnotationData();
    const radius = dotPx / this.canvasScale;
    canvas2D.save();
    canvas2D.setLineDash([]);
    for (const corner of points) {
      const { x, y } = calculateTruePosition({ x: corner.x, y: corner.y, width: 0, height: 0 });
      canvas2D.beginPath();
      canvas2D.arc(x, y, radius, 0, Math.PI * 2);
      canvas2D.shadowColor = "rgba(15, 23, 42, 0.35)";
      canvas2D.shadowBlur = 6 / this.canvasScale;
      canvas2D.fillStyle = "#ffffff";
      canvas2D.fill();
      canvas2D.shadowColor = "transparent";
      canvas2D.shadowBlur = 0;
      canvas2D.lineWidth = (dotPx === TOUCH_HANDLE_DOT_PX ? 2.5 : 2) / this.canvasScale;
      canvas2D.strokeStyle = boxStrokeColor(data);
      canvas2D.stroke();
    }
    canvas2D.restore();
  };

  private getCenterIndexByCursor = (positionX: number, positionY: number) => {
    const allCentersTable = this.getAllCentersTable();
    return allCentersTable.findIndex((item) =>
      this.checkEachRectBoundary(item.x, item.y, positionX, positionY)
    );
  };

  private checkEachRectBoundary = (
    rectCenterX: number,
    rectCenterY: number,
    positionX: number,
    positionY: number
  ) => {
    return (
      Math.abs(positionX - rectCenterX) <= this.mouseReach &&
      Math.abs(positionY - rectCenterY) <= this.mouseReach
    );
  };

  /**
   * The eight handles. startTransformation's index depends on this order: top row,
   * middle row, bottom row, left to right. Each `adjust` measures from the box as it
   * was when the drag began.
   */
  private getAllCentersTable = () => {
    const { shape } = this;
    const { x, y, width, height } = shape.getAnnotationData().mark;
    return [
      {
        x,
        y,
        adjust: (positionX: number, positionY: number) => {
          shape.adjustMark({
            x: positionX,
            y: positionY,
            width: width + x - positionX,
            height: height + y - positionY,
          });
        },
      },
      {
        x: x + width / 2,
        y,
        adjust: (_: number, positionY: number) => {
          shape.adjustMark({
            y: positionY,
            height: height + y - positionY,
          });
        },
      },
      {
        x: x + width,
        y,
        adjust: (positionX: number, positionY: number) => {
          shape.adjustMark({
            x,
            y: positionY,
            width: positionX - x,
            height: y + height - positionY,
          });
        },
      },
      {
        x,
        y: y + height / 2,
        adjust: (positionX: number) => {
          shape.adjustMark({
            x: positionX,
            width: width + x - positionX,
          });
        },
      },
      {
        x: x + width,
        y: y + height / 2,
        adjust: (positionX: number) => {
          shape.adjustMark({ width: positionX - x });
        },
      },
      {
        x,
        y: y + height,
        adjust: (positionX: number, positionY: number) => {
          shape.adjustMark({
            x: positionX,
            width: width + x - positionX,
            height: positionY - y,
          });
        },
      },
      {
        x: x + width / 2,
        y: y + height,
        adjust: (_: number, positionY: number) => {
          shape.adjustMark({
            height: positionY - y,
          });
        },
      },
      {
        x: x + width,
        y: y + height,
        adjust: (positionX: number, positionY: number) => {
          shape.adjustMark({
            width: positionX - x,
            height: positionY - y,
          });
        },
      },
    ];
  };
}
