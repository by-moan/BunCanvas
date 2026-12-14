import { Mixin } from "../../../internal/Mixin";
import { setHandler } from "../../../internal/setEventHandler";
import { EventTargetEmitter } from "./EventTargetEmitter";
import { KeyboardEventMixin } from "./KeyboardEventTarget";
import { MouseEventMixin } from "./MouseEventTarget";

export interface ICanvasEventTarget {
    onmousemove: ((evt: MouseEvent) => any) | null;
    onmousedown: ((evt: MouseEvent) => any) | null;
    onmouseup: ((evt: MouseEvent) => any) | null;
    onclick: ((evt: MouseEvent) => any) | null;
    oncontextmenu: ((evt: MouseEvent) => any) | null;
    onwheel: ((evt: WheelEvent) => any) | null;

    onkeydown: ((evt: KeyboardEvent) => any) | null;
    onkeyup: ((evt: KeyboardEvent) => any) | null;

    onfocus: ((evt: FocusEvent) => any) | null;
    onblur: ((evt: FocusEvent) => any) | null;
}


export class CanvasEventTarget extends Mixin(EventTargetEmitter, MouseEventMixin, KeyboardEventMixin) {
    #focusHandler: ((evt: FocusEvent) => any) | null = null;
    #blurHandler: ((evt: FocusEvent) => any) | null = null;

    get onfocus() { return this.#focusHandler; }
    set onfocus(fn: ((evt: FocusEvent) => any) | null) { this.#focusHandler = setHandler(this, 'focus', this.#focusHandler, fn); }

    get onblur() { return this.#blurHandler; }
    set onblur(fn: ((evt: FocusEvent) => any) | null) { this.#blurHandler = setHandler(this, 'blur', this.#blurHandler, fn); }
}