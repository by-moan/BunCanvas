import { Mixin } from "../../../internal/Mixin";
import { EventTargetEmitter } from "./EventTargetEmitter";
import { KeyboardEventMixin, KeyboardEventListenerNames } from "./KeyboardEventTarget";
import { MouseEventMixin, MouseEventListenerNames } from "./MouseEventTarget";
import { setHandler } from "../../../internal/setEventHandler";
import { InputEvent } from "../../../src/Event/InputEvent";

export interface IWindowEventTarget {
    onmousemove: ((evt: MouseEvent) => any) | null;
    onmousedown: ((evt: MouseEvent) => any) | null;
    onmouseup: ((evt: MouseEvent) => any) | null;
    onclick: ((evt: MouseEvent) => any) | null;
    oncontextmenu: ((evt: MouseEvent) => any) | null;
    onwheel: ((evt: WheelEvent) => any) | null;

    onkeydown: ((evt: KeyboardEvent) => any) | null;
    onkeyup: ((evt: KeyboardEvent) => any) | null;

    onresize: ((evt: Event) => any) | null;
    onfocus: ((evt: FocusEvent) => any) | null;
    onblur: ((evt: FocusEvent) => any) | null;

    oninput: ((evt: InputEvent) => any) | null;
}

export type WindowEventListenerNames = "resize" | "focus" | "blur" | "input" | KeyboardEventListenerNames | MouseEventListenerNames

export class WindowEventTarget extends Mixin(EventTargetEmitter, MouseEventMixin, KeyboardEventMixin) implements EventTargetEmitter, IWindowEventTarget {
    #resizeHandler: ((evt: Event) => any) | null = null;
    #focusHandler: ((evt: FocusEvent) => any) | null = null;
    #blurHandler: ((evt: FocusEvent) => any) | null = null;
    #inputHandler: ((evt: InputEvent) => any) | null = null;

    get onresize() { return this.#resizeHandler; }
    set onresize(fn: ((evt: Event) => any) | null) { this.#resizeHandler = setHandler(this, 'resize', this.#resizeHandler, fn); }

    get onfocus() { return this.#focusHandler; }
    set onfocus(fn: ((evt: FocusEvent) => any) | null) { this.#focusHandler = setHandler(this, 'focus', this.#focusHandler, fn); }

    get onblur() { return this.#blurHandler; }
    set onblur(fn: ((evt: FocusEvent) => any) | null) { this.#blurHandler = setHandler(this, 'blur', this.#blurHandler, fn); }

    get oninput() { return this.#resizeHandler; }
    set oninput(fn: ((evt: InputEvent) => any) | null) { this.#inputHandler = setHandler(this, 'input', this.#inputHandler, fn); }
}