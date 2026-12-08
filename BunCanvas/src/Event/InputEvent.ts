export interface InputEventInit extends EventInit {
    data?: string | null;
    isComposing?: boolean;
    inputType?: string;
    detail?: number;
    view?: Window | null;
}

export class InputEvent extends Event {
    readonly #data: string | null;
    readonly #isComposing: boolean;
    readonly #inputType: string;
    readonly #detail: number;
    readonly #view: Window | null;

    constructor(type: string, eventInitDict: InputEventInit = {}) {
        super(type, eventInitDict);

        this.#data = eventInitDict.data !== undefined ? eventInitDict.data : null;
        this.#isComposing = Boolean(eventInitDict.isComposing);
        this.#inputType = eventInitDict.inputType !== undefined ? String(eventInitDict.inputType) : "";
        this.#detail = eventInitDict.detail !== undefined ? Number(eventInitDict.detail) : 0;
        this.#view = eventInitDict.view !== undefined ? eventInitDict.view : null;
    }

    get data(): string | null {
        return this.#data;
    }

    get isComposing(): boolean {
        return this.#isComposing;
    }

    get inputType(): string {
        return this.#inputType;
    }

    // Inherited from UIEvent in the DOM hierarchy
    get detail(): number {
        return this.#detail;
    }

    get view(): Window | null {
        return this.#view;
    }

    get dataTransfer(): DataTransfer | null {
        return null;
    }

    getTargetRanges(): StaticRange[] {
        return [];
    }
}