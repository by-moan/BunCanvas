
if (!process.versions.bun) {
    throw new Error('BunCanvas only supports Bun! Other runtimes like Node or Deno are unsupported.')
}

export { Image } from "./src/Image";

export { FontFace } from "./src/FontFace";

export { TextMetrics } from "./src/TextMetrics";

export { MouseEvent } from "./src/Event/MouseEvent";
export { WheelEvent } from "./src/Event/WheelEvent";
export { KeyboardEvent } from "./src/Event/KeyboardEvent";
export { InputEvent } from "./src/Event/InputEvent";

export { CanvasGradient } from "./src/Canvas/canvasGradient";
export { Canvas } from "./src/Canvas";
export { CanvasRenderingContext2D } from "./src/Canvas/RenderingContexts/CanvasRenderingContext2D";

export { DOMMatrix } from "./dom/DOMMatrix";
export { Path2D } from "./src/Path2D";

export { Window, requestAnimationFrame } from "./src/Window";

export { Audio } from "./src/Audio";