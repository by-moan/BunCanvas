import { ptr } from "bun:ffi"

import { Canvas } from "../../../Canvas";
import { Image } from "../../../Image";
import { CanvasBlendMode, CanvasBlendModeArg } from "../../blendModes";
import { CanvasSmoothingQuality, CanvasSmoothingQualityArg } from "../../smoothingQuality";
import { CanvasLineJoin, CanvasLineJoinArg } from "../../lineJoin";
import { CanvasTextAlignment, CanvasTextAlignmentArg } from "../../textAlignment";
import { CanvasTextBaseline, CanvasTextBaselineArg } from "../../textBaseline";

import { DOMMatrix, getInternalArray } from "../../../../dom/DOMMatrix";
import { INTERNAL_TOKEN, throwIllegalConstructor } from "../../../../internal/ConstructEnforcer";
import { encodeCString, encoder, lib } from "../../../../internal/symbols";
import { CanvasBatchOperationType, GradientType } from "../../../../internal/native/enums";
import { ptrs } from "../../../../internal/pointers";
import { writePtrU64 } from "../../../../internal/native/memWrite";
import { TextMetrics } from "../../../TextMetrics";
import { Path2D } from "../../../Path2D";
import { CanvasGradient } from "../../canvasGradient";
import { ImageData } from "../../../ImageData";
import { CanvasRenderingContext2D, ctx2ds, Render2DState } from "./CanvasRenderingContext2DBase";


export class CanvasImmediateRenderingContext2D extends CanvasRenderingContext2D {
	#currentState : Render2DState = new Render2DState();
	#savedState : Render2DState = new Render2DState();
	#owner : Canvas;

	reset(token? : {}, w? : number ,h? : number){
		// if (token === INTERNAL_TOKEN && w && h ) {
		// 	let off = this.#alloc(16);
		
		// 	this.#i32[off >> 2] = CanvasBatchOperationType.Resize;
		// 	this.#i32[(off + 4) >> 2] = Number(w);
		// 	this.#i32[(off + 8) >> 2] = Number(h);

		// 	this.#scheduleFlush();
		// }
        if (w && h) {
            lib.symbols.canvas_resize(ptrs.get(this),w,h)
            this.#savedState = new Render2DState();
            this.#currentState = new Render2DState();
        }
	}

	#setStyleGradient(style: CanvasGradient, isStroke: boolean): boolean {
		const count = style.colors.length;
		const ptrArray = new BigUint64Array(count);
		
		for (let i = 0; i < count; i++) {
			ptrArray[i] = BigInt(ptr(style.colors[i]));
		}

		const offsetBuffer = new Float32Array(style.offsets);
		const nativeFn = isStroke 
			? lib.symbols.canvas_set_stroke_style_gradient 
			: lib.symbols.canvas_set_fill_style_gradient;

		return nativeFn(
			ptrs.get(this),
			style.type,
			ptr(style.points),
			count,
			ptr(ptrArray),
			ptr(offsetBuffer)
		);
	}

	get canvas() : Canvas {
		return this.#owner
	}
	
	set font(css: string) {
		// The native side will parse the CSS string, resolve a typeface and cache it.
		const normalized = css.trim().toLowerCase()
		if (lib.symbols.canvas_set_font(ptrs.get(this), encoder.encode(`${normalized}\0`))) {
			this.#currentState.fontCss = normalized;
		}
	}
	get font(): string { 
		return this.#currentState.fontCss;
	}
	
	set fillStyle(style : string | CanvasGradient) {
		if (style == this.#currentState.fillStyle) return;
		let res = false;
		if (typeof style === "string") {
			res = lib.symbols.canvas_set_fill_style(ptrs.get(this),encodeCString(style))
		} else if (style instanceof CanvasGradient) {
			res = this.#setStyleGradient(style, false);
		}
		if (res) this.#currentState.fillStyle = style;
	}
	get fillStyle(){
		return this.#currentState.fillStyle
	}
	set strokeStyle(style : string | CanvasGradient) {
		if (style == this.#currentState.strokeStyle) return;
		let res = false;
		if (typeof style === "string") {
			res = lib.symbols.canvas_set_stroke_style(ptrs.get(this),encodeCString(style.trim()))
		} else if (style instanceof CanvasGradient) {
			res = this.#setStyleGradient(style, true);
		}

		if (res) this.#currentState.strokeStyle = style;
	}
	get strokeStyle(){
		return this.#currentState.strokeStyle
	}
	set lineWidth(width : number) {
		let w = width<1?1:width;
		lib.symbols.canvas_set_stroke_width(ptrs.get(this),w)
		this.#currentState.lineWidth = w
	}
	get lineWidth() : number {
		return this.#currentState.lineWidth
	}
	
	set globalAlpha(a : number) {
		this.#currentState.globalAlpha = lib.symbols.canvas_set_global_alpha(ptrs.get(this),a)
	}
	
	get globalAlpha() {
		return this.#currentState.globalAlpha
	}

	set imageSmoothingQuality(v : CanvasSmoothingQualityArg) {
		let smQuality = CanvasSmoothingQuality[v];
		if (lib.symbols.canvas_set_image_smoothing_quality(ptrs.get(this),smQuality)) {
			this.#currentState.imageSmoothingQuality = v;
		}
	}
	
	get imageSmoothingQuality() : string {
		return this.#currentState.imageSmoothingQuality;
	}

	set imageSmoothingEnabled(v : boolean) {
		if (lib.symbols.canvas_set_image_smoothing_enabled(ptrs.get(this),v)){
			this.#currentState.imageSmoothingEnabled = v
		}
	}
	
	get imageSmoothingEnabled() : boolean {
		return this.#currentState.imageSmoothingEnabled;
	}

	set filter(v : string) {
		if (lib.symbols.canvas_set_filter(ptrs.get(this),encoder.encode(`${v}\0`))){
			this.#currentState.filter = v;
		}
	}
	
	get filter() : string {
		return this.#currentState.filter;
	}

	set globalCompositeOperation(operation : CanvasBlendModeArg) {
		const composite = CanvasBlendMode[operation]
		if (typeof composite === "undefined") return;
		if(lib.symbols.canvas_set_composite_operation(ptrs.get(this),composite)) {
			this.#currentState.compositeOperation = operation;
		}
	}
	
	get globalCompositeOperation() : string {
		return this.#currentState.compositeOperation as string
	}
	
	fillRect(x : number,y : number,w : number,h : number){
		lib.symbols.canvas_fill_rect(ptrs.get(this),x,y,w,h)
	}
	strokeRect(x : number,y : number,w : number,h : number){
		lib.symbols.canvas_stroke_rect(ptrs.get(this),x,y,w,h)
	}
	clearRect(x : number, y : number, w : number, h : number){
		lib.symbols.canvas_clear_rect(ptrs.get(this),x,y,w,h)
	}
	fillText(text:string,x:number,y:number, maxWidth = -1){
		lib.symbols.canvas_fill_text(ptrs.get(this),encoder.encode(`${text}\0`),x,y,maxWidth)
	}
	strokeText(text:string,x:number,y:number, maxWidth = -1){
		lib.symbols.canvas_stroke_text(ptrs.get(this),encoder.encode(`${text}\0`),x,y,maxWidth)
	}
	beginPath(){
		lib.symbols.canvas_path_begin(ptrs.get(this))
	}
	moveTo(x : number,y : number){
		lib.symbols.canvas_path_move_to(ptrs.get(this),x,y)
	}
	lineTo(x : number,y : number){
		lib.symbols.canvas_path_line_to(ptrs.get(this),x,y)
	}
	arc(x : number, y : number, radius : number, startAngle : number, endAngle : number){
		lib.symbols.canvas_path_arc(ptrs.get(this),x, y, radius, startAngle, endAngle)
	}
	ellipse(x : number, y : number, radiusX : number, radiusY : number, rotation : number, startAngle : number, endAngle : number, counterclockwise : boolean = false){
		lib.symbols.canvas_path_ellipse(ptrs.get(this),x, y, radiusX, radiusY, rotation, startAngle, endAngle, counterclockwise)
	}
	arcTo(x1 : number, y1 : number, x2 : number, y2 : number, radius : number){
		lib.symbols.canvas_path_arc_to(ptrs.get(this),x1, y1, x2, y2, radius)
	}
	bezierCurveTo(cp1x : number, cp1y : number, cp2x : number, cp2y : number, x : number, y : number){
		lib.symbols.canvas_path_bezier_to(ptrs.get(this),cp1x, cp1y, cp2x, cp2y, x, y)
	}
	quadraticCurveTo(cpx : number, cpy : number, x : number, y : number){
		lib.symbols.canvas_path_quad_to(ptrs.get(this),cpx,cpy, x, y)
	}
	closePath(){
		lib.symbols.canvas_path_close(ptrs.get(this))
	}
	rect(x : number, y : number, width : number, height : number){
		lib.symbols.canvas_path_rect(ptrs.get(this),x,y,width,height)
	}
	roundRect(x : number, y : number, width : number, height : number, radii: any){
		if (radii.constructor.name.toLowerCase().includes("array")){
			const arr = new Float32Array(radii);
			if(arr.some(Number.isNaN)) return;
			const len =arr.length;
			lib.symbols.canvas_path_roundrect_array(ptrs.get(this),x,y,width,height,ptr(arr), len)
			return;
		}else {
			lib.symbols.canvas_path_roundrect(ptrs.get(this),x,y,width,height,radii)
		}
	}
	fill(path? : Path2D){
		let _ptr = path?ptrs.get(path):null;
		lib.symbols.canvas_path_fill(ptrs.get(this), _ptr)
	}
	stroke(path : Path2D){
		let _ptr = path?ptrs.get(path):null;
		lib.symbols.canvas_path_stroke(ptrs.get(this), _ptr)
	}
	set shadowBlur(blur : number){
		lib.symbols.canvas_set_shadow_blur(ptrs.get(this),blur)
	}
	set shadowColor(col : string){
		lib.symbols.canvas_set_shadow_color(ptrs.get(this),encoder.encode(`${col}\0`))
	}
	set shadowOffsetX(x : number){
		lib.symbols.canvas_set_shadow_offsetX(ptrs.get(this),x)
	}
	set shadowOffsetY(y : number){
		lib.symbols.canvas_set_shadow_offsetY(ptrs.get(this),y)
	}
	set lineJoin(joinType : CanvasLineJoinArg){
		let ljType = CanvasLineJoin[joinType];
		if (lib.symbols.canvas_set_line_join(ptrs.get(this),ljType)) {
			this.#currentState.lineJoin = joinType
		}
	}
	get lineJoin() : string{
		return this.#currentState.lineJoin
	}
	
	drawImage(img: Image | Canvas, x: number, y: number): void;
	drawImage(img : Image | Canvas, x : number, y : number, w : number,h : number) : void;
	drawImage(img : Image | Canvas, sx : number, sy : number, sw : number, sh : number, dx : number, dy : number, dw : number, dh : number) : void;
	drawImage(img : Image | Canvas, ...args : Array<number>) {
		let _arr : number[] | Float32Array = args.length==2?[...args,img.width,img.height]:args;
		const arr = new Float32Array(_arr)
		const len = arr.length
		if (img instanceof Image) {
			lib.symbols.canvas_draw_image_imageType(ptrs.get(this),ptrs.get(img),ptr(arr),len)
			return;
		}
		if (img instanceof Canvas) {
			const ctx2d = ctx2ds.get(img);
			//Return if the canvas does not have a context that is an instance of BunCanvasSurfaceProvider
			if (!ctx2d) return
			let ctxPtr = ptrs.get(ctx2d!);
			lib.symbols.canvas_draw_image_canvasType(ptrs.get(this),ctxPtr,ptr(arr),len)
			return;
		}
		
		throw new TypeError("Failed to execute 'drawImage' on 'CanvasRenderingContext2D': The provided value is not of type '(Image or Canvas)'.")
	}
	getImageData(x: number, y: number, w: number, h: number): ImageData {
		super.getImageData(x,y,w,h)
		const arr = new Uint8ClampedArray(w * h * 4);
		lib.symbols.canvas_get_image_data(ptrs.get(this), x, y, w, h, ptr(arr));
		return new ImageData(arr, w, h);
	}
	putImageData(
		data: ImageData,
		dx: number,
		dy: number,
		dirtyX = 0,
		dirtyY = 0,
		dirtyWidth = data.width,
		dirtyHeight = data.height
	) {
		if (!(data instanceof ImageData)) {
			throw new TypeError(
				"Failed to execute 'putImageData' on 'CanvasRenderingContext2D': " +
				"parameter 1 is not of type 'ImageData'"
			);
		}

		lib.symbols.canvas_put_image_data(
			ptrs.get(this),
			dx,
			dy,
			data.width,
			data.height,
			dirtyX,
			dirtyY,
			dirtyWidth,
			dirtyHeight,
			ptr(data.data)
		);
	}
	save(){
		this.#savedState?.copyFrom(this.#currentState)
		lib.symbols.canvas_save(ptrs.get(this))
	}
	restore(){
		if (!this.#savedState) return
		this.#currentState?.copyFrom(this.#savedState)
		lib.symbols.canvas_restore(ptrs.get(this))
	}
	translate(x : number,y : number){
		lib.symbols.canvas_translate(ptrs.get(this),x,y)
	}
	rotate(deg : number){
		lib.symbols.canvas_rotate(ptrs.get(this),deg)
	}
	createConicGradient(a : number, x1 : number, y1 : number) : CanvasGradient;
	createConicGradient(...args : [number,number,number]) : CanvasGradient {
		if (args.length < 3) throw new TypeError(`Failed to execute 'createLinearGradient' on 'CanvasRenderingContext2D': 3 arguments required, but only ${args.length} present.`)
		return new CanvasGradient(INTERNAL_TOKEN,GradientType.Conic, ...args);
	}
	createLinearGradient(x1 : number, y1 : number, x2 : number, y2 : number) : CanvasGradient;
	createLinearGradient(...args : [number,number,number,number]) : CanvasGradient {
		if (args.length < 4) throw new TypeError(`Failed to execute 'createLinearGradient' on 'CanvasRenderingContext2D': 4 arguments required, but only ${args.length} present.`)
		return new CanvasGradient(INTERNAL_TOKEN,GradientType.Linear, ...args);
	}
	createRadialGradient(x1 : number, y1 : number, x2 : number, y2 : number, r0 : number, r1 : number) : CanvasGradient;
	createRadialGradient(...args : [number,number,number,number,number,number]) : CanvasGradient {
		if (args.length < 6) throw new TypeError(`Failed to execute 'createLinearGradient' on 'CanvasRenderingContext2D': 6 arguments required, but only ${args.length} present.`)
		return new CanvasGradient(INTERNAL_TOKEN,GradientType.Radial, ...args);
	}
	getTransform() : DOMMatrix {
		let arr = new Float32Array(16)
		lib.symbols.canvas_get_transform(ptrs.get(this),ptr(arr))
		return new DOMMatrix(arr);
	}
	setTransform(matrix : DOMMatrix) : void;
	setTransform(a : number, b : number,c : number,d : number,e : number,f : number) : void;
	setTransform(...args : any) : void {
		if (args[0] instanceof DOMMatrix) lib.symbols.canvas_set_transform(ptrs.get(this),ptr(getInternalArray(args[0])!))
		if (args.length == 6) {
			const mtx = new DOMMatrix([args[0],args[1],args[2],args[3],args[4],args[5]]);
			lib.symbols.canvas_set_transform(ptrs.get(this),getInternalArray(mtx)!)
		}
		if (args.length == 16) {
            const mtx = new DOMMatrix([args[0],args[1],args[2],args[3],args[4],args[5],args[5],args[6],args[7],args[8],args[9],args[10],args[11],args[12],args[13],args[14],args[15]])
            lib.symbols.canvas_set_transform(ptrs.get(this),ptr(getInternalArray(mtx)!))
        }
	}

	transform(a : number, b : number, c : number, d : number, e : number, f : number){
		const tf = this.getTransform();
		const mul = new DOMMatrix([a,b,c,d,e,f]);
		tf.multiplySelf(mul)
		this.setTransform(tf)
	}

	resetTransform() : void {
		lib.symbols.canvas_reset_transform(ptrs.get(this))
	}

	setLineDash(lines : number[]){
		if (lines.constructor.name.toLowerCase().includes("array")){
			let _a
			if (lines.length&1) {
				_a = lines.concat(Array.from(lines))
			}else {
				_a = lines;
			}
			const arr = new Float32Array(_a);
			if(arr.some(Number.isNaN)) return;
			lib.symbols.canvas_set_line_dash(ptrs.get(this),ptr(arr),arr.length,this.#currentState.lineDashOffset)
			this.#currentState.lineDash = _a;
			return;
		}
		
		throw new TypeError(`Failed to execute 'setLineDash' on 'CanvasRenderingContext2D': The provided value cannot be converted to a sequence.`)
	}
	getLineDash(){
		return this.#currentState.lineDash;
	}

	clip(){
		lib.symbols.canvas_path_clip(ptrs.get(this))
	}

	set lineDashOffset(v : number){
		if (this.#currentState.lineDash.length <= 0) {
			this.#currentState.lineDashOffset = 0;
			return
		}
		const arr = new Float32Array(this.#currentState.lineDash);
		lib.symbols.canvas_set_line_dash(ptrs.get(this),ptr(arr),arr.length,v)
		this.#currentState.lineDashOffset = v;
	}

	set textBaseline(baseline : CanvasTextBaselineArg){
		const bl = CanvasTextBaseline[baseline]
		if (typeof bl === "undefined") return;
		if (lib.symbols.canvas_set_text_baseline(ptrs.get(this),bl)) {
			this.#currentState.textBaseline = baseline
		}
	}

	set textAlign(alignment : CanvasTextAlignmentArg){
		const al = CanvasTextAlignment[alignment];
		if (typeof al === "undefined") return;
		if (lib.symbols.canvas_set_text_align(ptrs.get(this),al)) {
			this.#currentState.textAlign = alignment
		}
	}
	measureText(text : string) : TextMetrics {
		const pArr = new Float32Array(12)
		lib.symbols.canvas_measure_text(ptrs.get(this),encoder.encode(`${text}\0`),ptr(pArr))
		return new TextMetrics(
			INTERNAL_TOKEN,
			pArr[0], 
			pArr[1], 
			pArr[2], 
			pArr[3], 
			pArr[4], 
			pArr[5], 
			pArr[6], 
			pArr[7],
			pArr[8],
			pArr[9], 
			pArr[10], 
			pArr[11]
		)
	}
	// clearRect(x,y,w,h){
	//     lib.symbols.canvas_clear_rect(x,y,w,h)
	// }
    constructor(width : number, height : number, cnv : Canvas, args: any, token: {}) {
        super(args,token);
		if (token !== INTERNAL_TOKEN) throwIllegalConstructor(this)
		const { desynchronized = false, alpha = true, willReadFrequently = false } = args ?? {};
		const renderContextPtr = lib.symbols.canvas_get_context2D(width,height, desynchronized, alpha, willReadFrequently, true)
		this.#owner = cnv
		
		ptrs.set(this, renderContextPtr)
	}
    // 	constructor(iptr : Pointer | null, cnv : Canvas, args: any, token: {}) {
    // 		if (token !== INTERNAL_TOKEN) throwIllegalConstructor(this)
    // 		const { desynchronized = false, alpha = true } = args ?? {};
    // 		const cb = new JSCallback(this.#reset.bind(this),{
    // 			args: [],
    // 			returns: "void"
    // 		})
    // 		const renderContextPtr = lib.symbols.canvas_get_context2D(iptr, cb.ptr, desynchronized, alpha)
    // 		this.#owner = cnv
            
    // 		ptrs.set(this, renderContextPtr)
    // 	}
}

{
	const proto = CanvasImmediateRenderingContext2D.prototype;
	
	for (const key of Object.getOwnPropertyNames(proto)) {
		const desc = Object.getOwnPropertyDescriptor(proto, key);
		if (key == "constructor"){
			desc?desc.value.toString = () => {return`function ${proto.constructor.name}() { [native code] }`;}:undefined;
			continue
		}
		if (typeof desc?.value === "function") {
			desc.value.toString = () =>
				`function ${key}() { [native code] }`;
		}
	}
}