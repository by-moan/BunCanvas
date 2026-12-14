import { Canvas } from "../../../Canvas";
import { Image } from "../../../Image";
import { CanvasBlendModeArg } from "../../blendModes";
import { CanvasSmoothingQualityArg } from "../../smoothingQuality";
import { CanvasLineJoinArg } from "../../lineJoin";
import { CanvasTextAlignmentArg } from "../../textAlignment";
import { CanvasTextBaselineArg } from "../../textBaseline";

import { DOMMatrix, getInternalArray } from "../../../../dom/DOMMatrix";
import { TextMetrics } from "../../../TextMetrics";
import { Path2D } from "../../../Path2D";
import { CanvasGradient } from "../../canvasGradient";
import { ImageData } from "../../../ImageData";
import { INTERNAL_TOKEN, throwIllegalConstructor } from "../../../../internal/ConstructEnforcer";

export class CanvasRenderingContext2D {
	//#region Lifecycle & Context Management
	#readbacks = 0;
	#readsFrequently = false;
	get canvas(): Canvas {
		return undefined as unknown as Canvas;
	}

	reset(): void {}
	//#endregion

	//#region State Stack
	save(): void {}

	restore(): void {}
	//#endregion

	//#region Transformations
	translate(x: number, y: number): void {}

	rotate(deg: number): void {}

	scale(x: number, y: number): void {}

	getTransform(): DOMMatrix {
		return undefined as unknown as DOMMatrix;
	}

	setTransform(matrix: DOMMatrix): void;
	setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
	setTransform(...args: any[]): void {}

	transform(a: number, b: number, c: number, d: number, e: number, f: number): void {}

	resetTransform(): void {}
	//#endregion

	//#region Compositing, Filters & Image Smoothing
	set globalAlpha(a: number) {}
	get globalAlpha(): number {
		return undefined as unknown as number;
	}

	set globalCompositeOperation(operation: CanvasBlendModeArg) {}
	get globalCompositeOperation(): string {
		return undefined as unknown as string;
	}

	set filter(v: string) {}
	get filter(): string {
		return undefined as unknown as string;
	}

	set imageSmoothingEnabled(value: boolean) {}
	get imageSmoothingEnabled(): boolean {
		return undefined as unknown as boolean;
	}

	set imageSmoothingQuality(quality: CanvasSmoothingQualityArg) {}
	get imageSmoothingQuality(): string {
		return undefined as unknown as string;
	}
	//#endregion

	//#region Fill, Stroke & Gradient Styles
	set fillStyle(style: string | CanvasGradient) {}
	get fillStyle(): string | CanvasGradient {
		return undefined as unknown as string | CanvasGradient;
	}

	set strokeStyle(style: string | CanvasGradient) {}
	get strokeStyle(): string | CanvasGradient {
		return undefined as unknown as string | CanvasGradient;
	}

	createConicGradient(a: number, x1: number, y1: number): CanvasGradient;
	createConicGradient(...args: [number, number, number]): CanvasGradient {
		return undefined as unknown as CanvasGradient;
	}

	createLinearGradient(x1: number, y1: number, x2: number, y2: number): CanvasGradient;
	createLinearGradient(...args: [number, number, number, number]): CanvasGradient {
		return undefined as unknown as CanvasGradient;
	}

	createRadialGradient(x1: number, y1: number, x2: number, y2: number, r0: number, r1: number): CanvasGradient;
	createRadialGradient(...args: [number, number, number, number, number, number]): CanvasGradient {
		return undefined as unknown as CanvasGradient;
	}
	//#endregion

	//#region Line Styles
	set lineWidth(width: number) {}
	get lineWidth(): number {
		return undefined as unknown as number;
	}

	set lineJoin(joinType: CanvasLineJoinArg) {}
	get lineJoin(): string {
		return undefined as unknown as string;
	}

	set lineDashOffset(v: number) {}

	setLineDash(lines: number[]): void {}

	getLineDash(): number[] {
		return undefined as unknown as number[];
	}
	//#endregion

	//#region Shadows
	set shadowBlur(blur: number) {}

	set shadowColor(col: string) {}

	set shadowOffsetX(x: number) {}

	set shadowOffsetY(y: number) {}
	//#endregion

	//#region Rectangles
	fillRect(x: number, y: number, w: number, h: number): void {}

	strokeRect(x: number, y: number, w: number, h: number): void {}

	clearRect(x: number, y: number, w: number, h: number): void {}
	//#endregion

	//#region Paths & Clipping
	beginPath(): void {}

	closePath(): void {}

	moveTo(x: number, y: number): void {}

	lineTo(x: number, y: number): void {}

	bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void {}

	quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void {}

	arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void {}

	arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void {}

	ellipse(
		x: number,
		y: number,
		radiusX: number,
		radiusY: number,
		rotation: number,
		startAngle: number,
		endAngle: number,
		counterclockwise: boolean = false
	): void {}

	rect(x: number, y: number, width: number, height: number): void {}

	roundRect(x: number, y: number, width: number, height: number, radii: any): void {}

	fill(path?: Path2D): void {}

	stroke(path?: Path2D): void {}

	clip(path?: Path2D): void {}
	//#endregion

	//#region Text & Typography
	set font(css: string) {}
	get font(): string {
		return undefined as unknown as string;
	}

	set textAlign(alignment: CanvasTextAlignmentArg) {}

	set textBaseline(baseline: CanvasTextBaselineArg) {}

	fillText(text: string, x: number, y: number, maxWidth: number = -1): void {}

	strokeText(text: string, x: number, y: number, maxWidth: number = -1): void {}

	measureText(text: string): TextMetrics {
		return undefined as unknown as TextMetrics;
	}
	//#endregion

	//#region Images & Pixel Manipulation
	drawImage(img: Image | Canvas, x: number, y: number): void;
	drawImage(img: Image | Canvas, x: number, y: number, w: number, h: number): void;
	drawImage(
		img: Image | Canvas,
		sx: number,
		sy: number,
		sw: number,
		sh: number,
		dx: number,
		dy: number,
		dw: number,
		dh: number
	): void;
	drawImage(img: Image | Canvas, ...args: Array<number>): void {}

	getImageData(x: number, y: number, w: number, h: number): ImageData {
		if (!this.#readsFrequently) {
			if (this.#readbacks >= 1 && this.#readbacks <= 2) {
				console.warn("Canvas2D: Multiple readback operations using getImageData are faster with the willReadFrequently attribute set to true. See: https://html.spec.whatwg.org/multipage/canvas.html#concept-canvas-will-read-frequently")
				this.#readbacks+=5
			}else if (this.#readbacks < 1) {
				this.#readbacks++
			}
		}
		
		return undefined as unknown as ImageData;
	}

	putImageData(
		data: ImageData,
		dx: number,
		dy: number,
		dirtyX: number = 0,
		dirtyY: number = 0,
		dirtyWidth: number = data.width,
		dirtyHeight: number = data.height
	): void {}
	//#endregion

	constructor(args: any, token : {}){
		if (token !== INTERNAL_TOKEN) throwIllegalConstructor(this)
		this.#readsFrequently = args?.willReadFrequently ?? false
	}
}
export class Render2DState {
    lineWidth = 0;
    globalAlpha = 1;
    transform = new DOMMatrix()
    imageSmoothingQuality : CanvasSmoothingQualityArg = "low";
    imageSmoothingEnabled : boolean = true;
    fillStyle : string | CanvasGradient = "#000000";
    strokeStyle : string | CanvasGradient = "#000000";
    compositeOperation : CanvasBlendModeArg = "source-over";
    filter : string = "none";
    fontCss : string = "10px sans-serif";
    textBaseline : CanvasTextBaselineArg = "alphabetic";
    textAlign : CanvasTextAlignmentArg = "start";
    lineDash : number[] = []
    lineDashOffset : number = 0;
    lineJoin : CanvasLineJoinArg = "miter";

    constructor(other? : Render2DState){
        //Delegating copy for DRY
        if (other instanceof Render2DState) {
            this.copyFrom(other)
        }
    }

    copyFrom(other : Render2DState){
        if (other instanceof Render2DState) {
            this.lineWidth = other.lineWidth
            this.globalAlpha = other.globalAlpha
            getInternalArray(this.transform)!.set(getInternalArray(other.transform)!)
            this.imageSmoothingQuality = other.imageSmoothingQuality
            this.imageSmoothingEnabled = other.imageSmoothingEnabled
            this.fillStyle = other.fillStyle
            this.strokeStyle = other.strokeStyle
            this.compositeOperation = other.compositeOperation
            this.filter = other.filter
            this.fontCss = other.fontCss
            this.textBaseline = other.textBaseline
            this.textAlign = other.textAlign
            this.lineDash = [...other.lineDash];
            this.lineDashOffset = other.lineDashOffset
            this.lineJoin = other.lineJoin
        }
    }
}

export const ctx2ds = new WeakMap<Canvas,CanvasRenderingContext2D>()