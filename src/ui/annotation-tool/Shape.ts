import { IAnnotation } from "./Annotation";

/**
 * "obstructions" is the annotator's Obstructions step: marked objects are red, the rest
 * grey, and Not an object is hidden. "default" is every other view.
 */
export type PaintVariant = "default" | "obstructions";


export const defaultShapeStyle: IShapeStyle = {
  paddingX: 12,
  paddingY: 4,
  lineWidth: 2,
  shadowBlur: 10,
  fontSize: 12,
  fontColor: "#212529",
  fontBackground: "#f8f9fa",
  fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen-Sans, Ubuntu, Cantarell, 'Helvetica Neue', Helvetica, Arial, sans-serif",
  shapeBackground: "hsla(210, 16%, 93%, 0.2)",
  shapeStrokeStyle: "#d97706",
  shapeShadowStyle: "hsla(210, 9%, 31%, 0.35)",
  transformerBackground: "#111827",
  transformerSize: 10,
};

/** The style of a box the person drew, with the mouse or Add box. */
export const drawnBoxStyle: IShapeStyle = {
  ...defaultShapeStyle,
  shapeStrokeStyle: "#16a34a",
};

/**
 * A box's color in the default view: green if the person drew it, amber for a
 * suggestion. Not the brand blue, which is lost against shadows, dark vehicles and the
 * sky.
 */
export function boxStrokeColor({ editable }: { selected?: boolean; isRejected?: boolean; editable?: boolean }) {
  if (editable) return "#16a34a"; // green — user-drawn box
  return "#d97706"; // amber — a suggestion, answered or not
}

/**
 * Whether a box's outline is solid: a drawn box once it has a category, a suggestion
 * once it is answered. Shared with the landing page's preview.
 */
export function boxIsSolid({ selected, isRejected, editable, comment }: { selected?: boolean; isRejected?: boolean; editable?: boolean; comment?: string }) {
  if (editable) return Boolean(comment);
  return Boolean(selected || isRejected);
}

/** A box's line: solid once decided (boxIsSolid), dashed before. */
export function boxLineStyle(data: { selected?: boolean; isRejected?: boolean; editable?: boolean; comment?: string }, lineWidth = defaultShapeStyle.lineWidth) {
  return boxIsSolid(data) ? { width: 3, dash: [] as number[] } : { width: lineWidth, dash: [5, 5] };
}

/** A box's label colours in the default view: its colour, as boxStrokeColor. */
export function boxLabelColors({ editable }: { selected?: boolean; isRejected?: boolean; editable?: boolean }) {
  if (editable) return { background: "#16a34a", text: "white" }; // green — user-drawn
  return { background: "#d97706", text: "#111827" }; // amber — a suggestion
}

export interface IShapeStyle {
  paddingX: number;
  paddingY: number;
  lineWidth: number;
  shadowBlur: number;
  fontSize: number;
  fontColor: string;
  fontBackground: string;
  fontFamily: string;
  shapeBackground: string;
  shapeStrokeStyle: string;
  shapeShadowStyle: string;
  transformerBackground: string;
  transformerSize: number;
}

export interface IShapeBase {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IShapeAdjustBase {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface IShapeData extends IShapeBase {
  type: string;
}

/**
 * Where a box's name goes, given the names already placed. The first free spot of
 * three: the box's top-left corner, just above the box, or below the names it would
 * cover. If none is free it stays at the corner.
 */
export function placeLabel(
  box: IShapeBase,
  size: { width: number; height: number },
  placed: IShapeBase[],
  gap = 2
): IShapeBase {
  const at = (y: number) => ({ x: box.x, y, width: size.width, height: size.height });
  const overlaps = (a: IShapeBase, b: IShapeBase) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const free = (rect: IShapeBase) => rect.y >= 0 && !placed.some((p) => overlaps(rect, p));
  const corner = at(box.y);
  if (free(corner)) return corner;
  const above = at(box.y - size.height - gap);
  if (free(above)) return above;
  let rect = corner;
  for (let i = 0; i <= placed.length; i++) {
    const hit = placed.find((p) => overlaps(rect, p));
    if (!hit) return rect;
    rect = at(hit.y + hit.height + gap);
  }
  return corner;
}

export interface IShape {
  shapeStyle: IShapeStyle;
  /** Where the Obstructions view last drew the label, in stage px; null when it drew none. */
  labelRect: IShapeBase | null;
  onDragStart: (positionX: number, positionY: number) => void;
  onDrag: (positionX: number, positionY: number) => void;
  checkBoundary: (positionX: number, positionY: number) => boolean;
  paint: (
    canvas2D: CanvasRenderingContext2D,
    calculateTruePosition: (shapeData: IShapeBase) => IShapeBase,
    selected: boolean,
    displayLabel?: string,
    variant?: PaintVariant,
    labelAt?: { x: number; y: number }
  ) => IShapeBase;
  labelText: (displayLabel?: string) => string | null;
  measureLabel: (canvas2D: CanvasRenderingContext2D, labelText: string) => { width: number; height: number };
  getAnnotationData: () => IAnnotation;
  adjustMark: (adjustBase: IShapeAdjustBase) => void;
  setComment: (comment: string) => void;
  equal: (data: IAnnotation) => boolean;
}

/**
 * A box on the canvas. It edits the annotation data in place, so the component can read
 * positions straight from it. A rejected box cannot be moved or resized, since the
 * judgment is about the box as the model drew it.
 */
export class RectShape implements IShape {
  private readonly annotationData: IAnnotation<IShapeData>;

  private readonly onChangeCallBack: () => void;

  private dragStartOffset: { offsetX: number; offsetY: number };

  public readonly shapeStyle: IShapeStyle;

  /** Where the Obstructions view last drew this box's label, in stage px; null when it drew none. */
  public labelRect: IShapeBase | null = null;

  constructor(
    data: IAnnotation<IShapeData>,
    onChange: () => void,
    shapeStyle: IShapeStyle = defaultShapeStyle
  ) {
    this.annotationData = data;
    this.onChangeCallBack = onChange;
    this.shapeStyle = shapeStyle;
  }

  public onDragStart = (positionX: number, positionY: number) => {
    if (!this.annotationData.isRejected) {
      const { x, y } = this.annotationData.mark;
      this.dragStartOffset = {
        offsetX: positionX - x,
        offsetY: positionY - y,
      };
    }
  };

  public onDrag = (positionX: number, positionY: number) => {
    if (!this.annotationData.isRejected) {
      if (!this.dragStartOffset) {
        this.onDragStart(positionX, positionY);
      }
      this.annotationData.mark.x = positionX - this.dragStartOffset.offsetX;
      this.annotationData.mark.y = positionY - this.dragStartOffset.offsetY;
      this.onChangeCallBack();
    }
  };

  /**
   * Is this point inside the box? Compared both ways round, since a box drawn up or to
   * the left has a negative width or height.
   */
  public checkBoundary = (positionX: number, positionY: number) => {
    const {
      mark: { x, y, width, height },
    } = this.annotationData;

    return (
      ((positionX > x && positionX < x + width) ||
        (positionX < x && positionX > x + width)) &&
      ((positionY > y && positionY < y + height) ||
        (positionY < y && positionY > y + height))
    );
  };

  /**
   * Draws the box and its label, and returns its rect on the screen.
   *
   *   amber dashed   a suggestion not answered yet
   *   amber solid    an answered suggestion
   *   green          drawn by the person, dashed until it has a category
   *
   * In the "obstructions" variant:
   *
   *   red solid      marked as obstructing
   *   grey solid     not marked
   *   (hidden)       Not an object
   *
   * `selectedAnnotation` is the clicked box, not the annotation's own `selected`, which
   * is the person's answer. The clicked box has a fill and no label, since its panel
   * covers that spot.
   */
  public paint = (
    canvas2D: CanvasRenderingContext2D,
    calculateTruePosition: (shapeData: IShapeBase) => IShapeBase,
    selectedAnnotation: boolean,
    displayLabel?: string,
    variant: PaintVariant = "default",
    labelAt?: { x: number; y: number }
  ) => {
    const { x, y, width, height } = calculateTruePosition(
      this.annotationData.mark
    );
    this.labelRect = null;
    if (variant === "obstructions") {
      if (this.annotationData.comment !== "not_an_object") {
        this.paintObstructionAnswer(canvas2D, { x, y, width, height }, displayLabel, labelAt);
      }
      return { x, y, width, height };
    }
    // Paired with the restore() at the end. Shadow, dash, and fill settings are
    // all changed below and every shape paints onto the same shared context, so
    // leaving any of them set would bleed into the next box drawn.
    canvas2D.save();
    const {
      lineWidth,
      shadowBlur,
      shapeBackground,
      shapeShadowStyle,
    } = this.shapeStyle;

    canvas2D.shadowBlur = shadowBlur;
    canvas2D.shadowColor = shapeShadowStyle;

    const { comment } = this.annotationData;

    const strokeColor = boxStrokeColor(this.annotationData);
    const line = boxLineStyle(this.annotationData, lineWidth);
    canvas2D.setLineDash(line.dash);

    canvas2D.strokeStyle = strokeColor;
    canvas2D.lineWidth = line.width;
    canvas2D.strokeRect(x, y, width, height);
    canvas2D.setLineDash([]); // Reset dash for subsequent drawing (like shadows/labels)

    if (selectedAnnotation) {
      canvas2D.fillStyle = shapeBackground;
      canvas2D.fillRect(x, y, width, height);
    } else {
      if (comment) {
        const labelText = displayLabel ?? comment.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

        const label = boxLabelColors(this.annotationData);
        this.paintLabel(canvas2D, labelAt?.x ?? x, labelAt?.y ?? y, labelText, label.background, label.text);
      }
    }
    canvas2D.restore();

    return { x, y, width, height };
  };

  /** One box in the Obstructions step: red when marked, grey otherwise. No dash, box fill or transformer. */
  private paintObstructionAnswer = (
    canvas2D: CanvasRenderingContext2D,
    { x, y, width, height }: IShapeBase,
    displayLabel?: string,
    labelAt?: { x: number; y: number }
  ) => {
    const marked = this.annotationData.obstructs === true;
    canvas2D.save();
    canvas2D.setLineDash([]);
    canvas2D.strokeStyle = marked ? "#dc2626" : "#6b7280";
    canvas2D.lineWidth = marked ? 3 : 2;
    canvas2D.strokeRect(x, y, width, height);

    const { comment } = this.annotationData;
    if (comment) {
      const labelText = displayLabel ?? comment.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      // Kept so a click on the label marks this box (pickJudgeLabel)
      this.labelRect = this.paintLabel(
        canvas2D,
        labelAt?.x ?? x,
        labelAt?.y ?? y,
        labelText,
        marked ? "#dc2626" : "#e5e7eb",
        marked ? "white" : "#111827"
      );
    }
    canvas2D.restore();
  };

  /** The name painted on this box, or null when it has none */
  public labelText = (displayLabel?: string) => {
    const { comment } = this.annotationData;
    if (!comment) return null;
    return displayLabel ?? comment.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  /** The size paintLabel draws a name at, so names can be placed before painting */
  public measureLabel = (canvas2D: CanvasRenderingContext2D, labelText: string) => {
    const { paddingX, paddingY, fontSize, fontFamily } = this.shapeStyle;
    canvas2D.save();
    canvas2D.font = `bold ${fontSize}px ${fontFamily}`;
    const width = canvas2D.measureText(labelText).width + paddingX * 2;
    canvas2D.restore();
    return { width, height: fontSize + paddingY * 2 };
  };

  /** A box's label, on a rounded rectangle at its top-left corner. */
  private paintLabel = (
    canvas2D: CanvasRenderingContext2D,
    x: number,
    y: number,
    labelText: string,
    background: string,
    textColor: string
  ) => {
    const { paddingX, paddingY, fontSize, fontFamily } = this.shapeStyle;
    canvas2D.font = `bold ${fontSize}px ${fontFamily}`;
    const rectW = canvas2D.measureText(labelText).width + paddingX * 2;
    const rectH = fontSize + paddingY * 2;
    const radius = 5;

    canvas2D.fillStyle = background;
    canvas2D.beginPath();
    canvas2D.moveTo(x + radius, y);
    canvas2D.lineTo(x + rectW - radius, y);
    canvas2D.quadraticCurveTo(x + rectW, y, x + rectW, y + radius);
    canvas2D.lineTo(x + rectW, y + rectH - radius);
    canvas2D.quadraticCurveTo(x + rectW, y + rectH, x + rectW - radius, y + rectH);
    canvas2D.lineTo(x + radius, y + rectH);
    canvas2D.quadraticCurveTo(x, y + rectH, x, y + rectH - radius);
    canvas2D.lineTo(x, y + radius);
    canvas2D.quadraticCurveTo(x, y, x + radius, y);
    canvas2D.closePath();
    canvas2D.fill();

    canvas2D.textBaseline = "middle";
    canvas2D.fillStyle = textColor;
    canvas2D.fillText(labelText, x + paddingX, y + rectH / 2);
    return { x, y, width: rectW, height: rectH };
  };

  public adjustMark = ({
    x = this.annotationData.mark.x,
    y = this.annotationData.mark.y,
    width = this.annotationData.mark.width,
    height = this.annotationData.mark.height,
  }: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  }) => {
    if (!this.annotationData.isRejected) {
      this.annotationData.mark.x = x;
      this.annotationData.mark.y = y;
      this.annotationData.mark.width = width;
      this.annotationData.mark.height = height;
      this.onChangeCallBack();
    }
  };

  public getAnnotationData = () => {
    return this.annotationData;
  };

  public setComment = (comment: string) => {
    this.annotationData.comment = comment;
  };

  /**
   * Whether the data still describes this shape, by position and label only. The
   * answers are left out, since they change all the time and should not rebuild the
   * shapes.
   */
  public equal = (data: IAnnotation) => {
    return (
      data.id === this.annotationData.id &&
      data.comment === this.annotationData.comment &&
      data.mark.x === this.annotationData.mark.x &&
      data.mark.y === this.annotationData.mark.y &&
      data.mark.width === this.annotationData.mark.width &&
      data.mark.height === this.annotationData.mark.height
    );
  };
}
