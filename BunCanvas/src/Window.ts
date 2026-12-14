import { lib,encoder, dlPath } from "../internal/symbols.js";
import { MouseEvent } from "./Event/MouseEvent.js"

import { dlopen, ptr, toArrayBuffer, JSCallback, CString } from "bun:ffi"
import { KeyboardEvent, KeyboardEventCode, KeyboardEventKey } from "./Event/KeyboardEvent.js";
import { FontFace } from "./FontFace.js";

// @ts-expect-error Suppressing missing default export for text asset import
import WindowThread from "../internal/WindowThread.js" with { type:"text" };
import { Canvas } from "./Canvas.js";
import { WheelEvent } from "./Event/WheelEvent.js";
import { GLFW_CODE_MAP, GLFW_KEY_MAP, GLFW_KEY_MAP_SHIFT } from "../internal/window/glfwKeyMap.js";
import { ptrs } from "../internal/pointers.js";
import { WindowEventListenerNames, WindowEventTarget } from "./Event/Targets/WindowEventTarget.js";
import { ctx2ds } from "./Canvas/RenderingContexts/CanvasRenderingContext2D.js";
import { InputEvent } from "./Event/InputEvent.js";

// #region Init
let requestedFrames : ((arg?: number)=>void)[] = []

let render_thread : Worker;

//Avoid making native calls if the library is imported on a worker thread
if (Bun.isMainThread) {
	lib.symbols.glfw_init();

	if (process.platform !== "darwin"){
		render_thread = new Worker(
			URL.createObjectURL(new Blob([WindowThread], {type: "application/javascript"})),
			{ref:false}
		);
	}

	lib.symbols.canvas_init_gpu_context();
}



//#endregion

export class Window extends WindowEventTarget {
	#wPropertiesViewer = new Int32Array(toArrayBuffer(lib.symbols.get_wPropertiesViewer()!,0, 6 * 4));

	#mMoveViewer = new Float64Array(toArrayBuffer(lib.symbols.get_mMoveViewer()!,0, 9 * 8));
	#mClickViewer = new Float64Array(toArrayBuffer(lib.symbols.get_mClickViewer()!,0, 9 * 8));
	#mDownViewer = new Float64Array(toArrayBuffer(lib.symbols.get_mDownViewer()!,0, 9 * 8));
	#mUpViewer = new Float64Array(toArrayBuffer(lib.symbols.get_mUpViewer()!,0, 9 * 8));
	#mWheelViewer = new Float64Array(toArrayBuffer(lib.symbols.get_mWheelViewer()!,0, 5 * 8));

	#kDownViewer = new Int32Array(toArrayBuffer(lib.symbols.get_kDownViewer()!,0, 7 * 4));
	#kUpViewer = new Int32Array(toArrayBuffer(lib.symbols.get_kUpViewer()!,0, 7 * 4));

	#wInputViewer = new Uint32Array(toArrayBuffer(lib.symbols.get_inputViewer()!,0, 2 * 4));

	#canvases : Array<Canvas> = []
	

	#getGlfwKeyLocation(kcode: number): number {
	if (kcode >= 320 && kcode <= 336) {
		return KeyboardEvent.DOM_KEY_LOCATION_NUMPAD;
	}
	if (kcode >= 340 && kcode <= 343) {
		return KeyboardEvent.DOM_KEY_LOCATION_LEFT;
	}
	if (kcode >= 344 && kcode <= 347) {
		return KeyboardEvent.DOM_KEY_LOCATION_RIGHT;
	}
	return KeyboardEvent.DOM_KEY_LOCATION_STANDARD;
	}

	#createKeyboardEvent(type: "keydown" | "keyup", viewer: ArrayLike<number>): KeyboardEvent {
		const repeat = Boolean(viewer[1]);
		const kcode = viewer[2] as keyof typeof GLFW_CODE_MAP;
		const shiftKey = Boolean(viewer[3]);
		const ctrlKey = Boolean(viewer[4]);
		const altKey = Boolean(viewer[5]);
		const metaKey = Boolean(viewer[6]);

		const key = (shiftKey
			? (GLFW_KEY_MAP_SHIFT[kcode] ?? "Unknown")
			: (GLFW_KEY_MAP[kcode] ?? "Unknown")) as KeyboardEventKey;
		const code = (GLFW_CODE_MAP[kcode] ?? "Unknown") as KeyboardEventCode;

		return new KeyboardEvent(type, {
			key,
			code,
			location: this.#getGlfwKeyLocation(Number(kcode)),
			repeat,
			shiftKey,
			ctrlKey,
			altKey,
			metaKey,
			bubbles: true,
			cancelable: true,
		});
	}

	#processEvents() {
		const eArr : Array<Event> = []
		if (this.#wPropertiesViewer[0] !== 0) {
			this.#wPropertiesViewer[0] = 0;
			if (this.hasListeners("resize")) {
				this.dispatchEvent(new Event("resize"));
			}
		}

		if (this.#mMoveViewer[0] !== 0) {
			this.#mMoveViewer[0] = 0;
			if (this.hasListeners("mousemove") || this.#canvases.some((cnv)=>{return cnv.hasListeners("mousemove")})) {
				const evt = new MouseEvent("mousemove", {
					button: 0,
					buttons: this.#mMoveViewer[5],
					clientX: this.#mMoveViewer[1],
					clientY: this.#mMoveViewer[2],
					movementX: this.#mMoveViewer[3],
					movementY: this.#mMoveViewer[4],
					screenX: this.#mMoveViewer[1],
					screenY: this.#mMoveViewer[2],
					shiftKey: Boolean(this.#mMoveViewer[6]),
					ctrlKey: Boolean(this.#mMoveViewer[7]),
					altKey: Boolean(this.#mMoveViewer[8]),
					metaKey: Boolean(this.#mMoveViewer[9]),
					bubbles: true,
					cancelable: true,
				});
				eArr.push(evt)
				this.dispatchEvent(evt);
			}
		}

		if (this.#mDownViewer[0] !== 0) {
			this.#mDownViewer[0] = 0;

			if (this.#mDownViewer[3] === 2 && (this.hasListeners("contextmenu") || this.#canvases.some((cnv)=>{return cnv.hasListeners("contextmenu")}))) {
				const ctxEvt = new MouseEvent("contextmenu", {
					clientX: this.#mDownViewer[1],
					clientY: this.#mDownViewer[2],
					button: this.#mDownViewer[3],
					buttons: this.#mDownViewer[4],
					shiftKey: Boolean(this.#mDownViewer[5]),
					ctrlKey: Boolean(this.#mDownViewer[6]),
					altKey: Boolean(this.#mDownViewer[7]),
					metaKey: Boolean(this.#mDownViewer[8]),
					screenX: this.#mDownViewer[1],
					screenY: this.#mDownViewer[2],
					bubbles: true,
					cancelable: true,
				});
				eArr.push(ctxEvt)
				this.dispatchEvent(ctxEvt);
			}

			if (this.hasListeners("mousedown") || this.#canvases.some((cnv)=>{return cnv.hasListeners("mousedown")})) {
				const evt = new MouseEvent("mousedown", {
					clientX: this.#mDownViewer[1],
					clientY: this.#mDownViewer[2],
					button: this.#mDownViewer[3],
					buttons: this.#mDownViewer[4],
					shiftKey: Boolean(this.#mDownViewer[5]),
					ctrlKey: Boolean(this.#mDownViewer[6]),
					altKey: Boolean(this.#mDownViewer[7]),
					metaKey: Boolean(this.#mDownViewer[8]),
					screenX: this.#mDownViewer[1],
					screenY: this.#mDownViewer[2],
					bubbles: true,
					cancelable: true,
				});
				eArr.push(evt)
				this.dispatchEvent(evt);
			}
		}

		if (this.#mUpViewer[0] !== 0) {
			this.#mUpViewer[0] = 0;
			if (this.hasListeners("mouseup") || this.#canvases.some((cnv)=>{return cnv.hasListeners("mouseup")})) {
				const evt = new MouseEvent("mouseup", {
					clientX: this.#mUpViewer[1],
					clientY: this.#mUpViewer[2],
					button: this.#mUpViewer[3],
					buttons: this.#mUpViewer[4],
					shiftKey: Boolean(this.#mUpViewer[5]),
					ctrlKey: Boolean(this.#mUpViewer[6]),
					altKey: Boolean(this.#mUpViewer[7]),
					metaKey: Boolean(this.#mUpViewer[8]),
					screenX: this.#mUpViewer[1],
					screenY: this.#mUpViewer[2],
					bubbles: true,
					cancelable: true,
				});
				eArr.push(evt)
				this.dispatchEvent(evt);
			}
		}

		if (this.#mClickViewer[0] !== 0) {
			this.#mClickViewer[0] = 0;
			if (this.hasListeners("click") || this.#canvases.some((cnv)=>{return cnv.hasListeners("click")})) {
				const evt = new MouseEvent("click", {
					clientX: this.#mClickViewer[1],
					clientY: this.#mClickViewer[2],
					button: this.#mClickViewer[3],
					buttons: this.#mClickViewer[4],
					shiftKey: Boolean(this.#mClickViewer[5]),
					ctrlKey: Boolean(this.#mClickViewer[6]),
					altKey: Boolean(this.#mClickViewer[7]),
					metaKey: Boolean(this.#mClickViewer[8]),
					screenX: this.#mClickViewer[1],
					screenY: this.#mClickViewer[2],
					detail: 1,
					bubbles: true,
					cancelable: true,
				});
				eArr.push(evt)
				this.dispatchEvent(evt);
			}
		}

		if (this.#mWheelViewer[0] !== 0) {
			this.#mWheelViewer[0] = 0;
			if (this.hasListeners("wheel") || this.#canvases.some((cnv)=>{return cnv.hasListeners("wheel")})) {
				const evt = new WheelEvent("wheel", {
					deltaX: -this.#mWheelViewer[1] * 120,
					deltaY: -this.#mWheelViewer[2] * 120,
					deltaMode: WheelEvent.DOM_DELTA_PIXEL,
					button: this.#mWheelViewer[3],
					buttons: this.#mWheelViewer[4],
					// Use current cursor position from #mMoveViewer[1]/[2] (indices [3]/[4] were movementX/Y)
					clientX: this.#mMoveViewer[1],
					clientY: this.#mMoveViewer[2],
					screenX: this.#mMoveViewer[1],
					screenY: this.#mMoveViewer[2],
					shiftKey: Boolean(this.#mMoveViewer[6]),
					ctrlKey: Boolean(this.#mMoveViewer[7]),
					altKey: Boolean(this.#mMoveViewer[8]),
					metaKey: Boolean(this.#mMoveViewer[9]),
					bubbles: true,
					cancelable: true,
				});
				eArr.push(evt)
				this.dispatchEvent(evt);
			}
		}

		if (this.#kDownViewer[0] !== 0) {
			this.#kDownViewer[0] = 0;
			if (this.hasListeners("input")) {
				const key = (GLFW_KEY_MAP[this.#kDownViewer[2] as keyof typeof GLFW_KEY_MAP] ?? "Unknown") as KeyboardEventCode
				let actionType = null;
				switch(key) {
					case "Backspace":{
						actionType = "deleteContentBackward"
						break;
					}
					case "Delete":{
						actionType = "deleteContentForward"
						break;
					}
					case "Enter":{
						actionType = "insertLineBreak"
						break;
					}
					default:{}
				}
				if (actionType){
					const inputEvent = new InputEvent("input", {
						bubbles: true,
						cancelable: false,
						data: null,
						inputType: actionType,
						isComposing: false,
					});
					this.dispatchEvent(inputEvent);
				}
				//@ts-expect-error it *actually* does have overlap, from a-z, f1-f12 and modifiers seeing if it is "v" between all of those
				if (process.platform != 'darwin'?this.#kDownViewer[4]:this.#kDownViewer[6] && key == "v"){
					const clipBuffer = lib.symbols.get_clipboard_contents();
					if (clipBuffer && this.hasListeners("input")) {
						const str = new CString(clipBuffer).toString()
						const inputEvent = new InputEvent("input", {
							bubbles: true,
							cancelable: false,
							data: str,
							inputType: "insertFromPaste",
							isComposing: false,
						});
						this.dispatchEvent(inputEvent);
					}
				}
			}
			if (this.hasListeners("keydown") || this.#canvases.some((cnv)=>{return cnv.hasListeners("keydown")})) {
				const evt = this.#createKeyboardEvent("keydown", this.#kDownViewer);
				eArr.push(evt)
				this.dispatchEvent(evt);
			}
		}

		if (this.#kUpViewer[0] !== 0) {
			this.#kUpViewer[0] = 0;
			if (this.hasListeners("keyup") || this.#canvases.some((cnv)=>{return cnv.hasListeners("keyup")})) {
				const evt = this.#createKeyboardEvent("keyup", this.#kUpViewer);
				eArr.push(evt)
				this.dispatchEvent(evt);
			}
		}

		if (this.#wPropertiesViewer[4] !== 0) {
			this.#wPropertiesViewer[4] = 0;
			if (this.hasListeners("focus")) {
				const evt = new Event("focus");
				// eArr.push(evt)
				this.dispatchEvent(evt);
			}
		}

		if (this.#wPropertiesViewer[5] !== 0) {
			this.#wPropertiesViewer[5] = 0;
			if (this.hasListeners("blur")) {
				const evt = new Event("blur")
				// eArr.push(evt)
				this.dispatchEvent(evt);
			}
		}

		if (this.#wInputViewer[0] !== 0) {
			this.#wInputViewer[0] = 0;
			if (this.hasListeners("input")) {
				const char = String.fromCodePoint(this.#wInputViewer[1]);

				const inputEvent = new InputEvent("input", {
					bubbles: true,
					cancelable: false,
					data: char,
					inputType: "insertText",
					isComposing: false,
				});
				this.dispatchEvent(inputEvent);
			}
		}
		this.#processEventsOnCanvases(eArr)
	}

	#processEventsOnCanvases(events : Array<Event>) {
		for (const canvas of this.#canvases) {
			const cRect = canvas.getBoundingClientRect()
			//Only fire events if the mouse is inside the canvas' rect
			if (
				this.#mMoveViewer[1] >= cRect.left && this.#mMoveViewer[2] >= cRect.top &&
				this.#mMoveViewer[1] <= cRect.right && this.#mMoveViewer[2] <= cRect.bottom
			){
				for (const event of events) {
					canvas.dispatchEvent(event)
				}
			}
		}
	}

	maxFramerate = 0
	#isFullscreen = false;

	addEventListener(type: WindowEventListenerNames, callback: EventListenerOrEventListenerObject | null, options?: AddEventListenerOptions | boolean): void;
    addEventListener(type: string, callback: EventListenerOrEventListenerObject | null, options?: AddEventListenerOptions | boolean): void;
    addEventListener(type: string, callback: EventListenerOrEventListenerObject | null, options?: AddEventListenerOptions | boolean): void {
		if(!type || !callback) throw new TypeError(`Failed to execute 'addEventListener' on '${this.constructor.name}': 2 arguments required, but only ${Number(!!type)+Number(!!callback)+Number(!!options)} present.`)
		super.addEventListener(type, callback, options);
    }
	get fullscreen(){
		return this.#isFullscreen;
	}
	set fullscreen(v : boolean){
		lib.symbols.window_set_fullscreen(v)
		this.#isFullscreen = v;
	}

	toggleFullscreen(){
		this.#isFullscreen = this.#isFullscreen?false:true
		lib.symbols.window_set_fullscreen(this.#isFullscreen)
	}

	#vsync = true;
	get vsync(){return this.#vsync}

	set vsync(v : boolean){
		this.#vsync = v
		lib.symbols.set_vsync(v)
	}

	fonts = {
		add(font : FontFace){
			if (!font._nativePtr) throw new TypeError("Font was not loaded");
			lib.symbols.font_add_to_registry(encoder.encode(`${font.family}\0`),font._nativePtr)
		}
	}

	get innerWidth(){
		return this.#wPropertiesViewer[1]
	}
	get innerHeight(){
		return this.#wPropertiesViewer[2]
	}

	constructor(width : number, height : number, title = "App", args : {vsync:boolean, maxFramerate:number}) {
		super();

		if (!Bun.isMainThread) {
			console.error(`[CRIT_ERR] Creating the window in a worker thread is unsupported.`)
			process.exit(-1)
		}

		if (process.platform !== "darwin") (render_thread as any).ref?.();
		this.#wPropertiesViewer[1] = width;
		this.#wPropertiesViewer[2] = height;

		const { vsync = true, maxFramerate = 0 } = args ?? {};
		this.#vsync = vsync;
		this.maxFramerate = maxFramerate;
		
		if (process.platform !== "darwin") {
			render_thread.onerror = (msg) => {
				console.error("Render thread error:", msg);
			};

			// Pre-encode string buffer once to avoid runtime allocations
			const titleBuf = encoder.encode(`${title}\0`);

			render_thread.postMessage({ 
				w: width, 
				h: height, 
				t: titleBuf, 
				vsync: this.#vsync, 
				nativePath: dlPath 
			});

			let shuttingDown = false;
			let pendingFrame = false;
			let lastFrame = performance.now();

			const loop = () => {
				// lib.symbols.signal_frame_ready();
				if (this.#wPropertiesViewer[3] && !shuttingDown) {
					shuttingDown = true;
					WindowThread.unref?.()
					lib.symbols.destroy_window();
					lib.symbols.images_cleanup();
					process.exit(0);
				} else if (shuttingDown) return;

				
				this.#processEvents();

				const frameInterval = this.maxFramerate > 0 ? 1000 / this.maxFramerate : 0;
				const now = performance.now();
				const delta = now - lastFrame;

				// Process frame if maxFramerate is uncapped, vsync is on, or interval elapsed
				if (frameInterval === 0 || this.#vsync || delta >= frameInterval) {
					if (frameInterval > 0) {
						lastFrame = now - (delta % frameInterval);
					}

					if (!pendingFrame) {
						const queueLen = requestedFrames.length;
						if (queueLen > 0) {
							// Atomic swap avoids .splice() O(N) array re-indexing
							const framesToProcess = requestedFrames;
							requestedFrames = [];
							for (let i = 0; i < queueLen; i++) {
								framesToProcess[i](now);
							}
						}
					}
						lib.symbols.canvas_flush_gpu();
				}
				if (!this.#vsync) setImmediate(loop);
			};

			render_thread.onmessage = (msg) => {
				const frameSignal = msg.data;

				if (frameSignal === 0) {
					loop()
				}
				if (frameSignal === 1) {
					lib.symbols.create_window(width, height, titleBuf);
				}
				if (frameSignal === 2 && !shuttingDown) {
					shuttingDown = true;
					WindowThread.unref?.()
					lib.symbols.destroy_window();
					lib.symbols.images_cleanup();
					process.exit(0);
				};
			}

			loop()
		}else /* MACOS JS LOOP */ {
			const titleBuf = encoder.encode(`${title}\0`);
			lib.symbols.setup_render_thread(width, height, titleBuf, 0, vsync);
			lib.symbols.create_window(width, height, titleBuf);

			const frameInterval = this.maxFramerate > 0 ? 1000 / this.maxFramerate : 0;
			let lastFrameTime = performance.now();

			const loop = () =>{
				if (this.#wPropertiesViewer[3] == 1) {
					lib.symbols.destroy_window();
					process.exit(0);
					return;
				}

				const now = performance.now();
				const delta = now - lastFrameTime;

				if (frameInterval === 0 || delta >= frameInterval) {
					lastFrameTime = frameInterval > 0 ? now - (delta % frameInterval) : now;
					lib.symbols.update_window();

					this.#processEvents();
					if (requestedFrames.length > 0) {
						const framesToProcess = requestedFrames;
						requestedFrames = [];
						for (let i = 0; i < framesToProcess.length; i++) {
							framesToProcess[i](now);
						}
					}

				}
				setImmediate(loop)
			};

			setImmediate(loop);
		}
		
	}

	append(canvas : Canvas){
		setImmediate(()=>{
			const ctx2d = ctx2ds.get(canvas);
			const canvasPtr = ptrs.get(ctx2d!)
			if (canvasPtr == undefined) {
				console.error("Canvas was not found")
				return
			}
			this.#canvases.push(canvas)
			lib.symbols.canvas_append(canvasPtr)
		})
	}

	requestAnimationFrame(callback :(cb : any)=>void) : void {
		requestedFrames.push(callback);
	}
};

{
	const proto = Window.prototype;
	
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

let rAf;
rAf = function requestAnimationFrame(callback :(cb : any)=>void, target? : Window) : void {
	if (!target) {
		requestedFrames.push(callback);
	}else {
		target.requestAnimationFrame(callback);
	}
}
rAf.toString = () =>
	`function requestAnimationFrame() { [native code] }`;

export const requestAnimationFrame = rAf

