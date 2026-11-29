import { CString, Pointer } from "bun:ffi";
import { encodeCString, lib } from "../internal/symbols";
import { ptrs } from "../internal/pointers";

const registry = new FinalizationRegistry<bigint | Pointer | null>((ptr) => {
    lib.symbols.audio_destroy(ptr);
});

lib.symbols.audio_backend_init();

export type CanPlayTypeResult = "" | "maybe" | "probably";
export type PreloadMode = "none" | "metadata" | "auto" | "";

export class MediaError {
    static readonly MEDIA_ERR_ABORTED = 1;
    static readonly MEDIA_ERR_NETWORK = 2;
    static readonly MEDIA_ERR_DECODE = 3;
    static readonly MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

    readonly code: number;
    readonly message: string;

    constructor(code: number, message = "") {
        this.code = code;
        this.message = message;
    }
}

export class Audio extends EventTarget {
    static readonly HAVE_NOTHING = 0;
    static readonly HAVE_METADATA = 1;
    static readonly HAVE_CURRENT_DATA = 2;
    static readonly HAVE_FUTURE_DATA = 3;
    static readonly HAVE_ENOUGH_DATA = 4;

    static readonly NETWORK_EMPTY = 0;
    static readonly NETWORK_IDLE = 1;
    static readonly NETWORK_LOADING = 2;
    static readonly NETWORK_NO_SOURCE = 3;

    #src = "";
    #currentSrc = "";
    #preload: PreloadMode = "auto";
    #autoplay = false;
    #defaultMuted = false;
    #defaultPlaybackRate = 1.0;
    #preservesPitch = true;
    #crossOrigin: string | null = null;
    #error: MediaError | null = null;
    #pollTimer: Timer | null = null;
    #lastReportedTime = 0;

    oncanplay: ((ev: Event) => unknown) | null = null;
    oncanplaythrough: ((ev: Event) => unknown) | null = null;
    ondurationchange: ((ev: Event) => unknown) | null = null;
    onended: ((ev: Event) => unknown) | null = null;
    onerror: ((ev: Event) => unknown) | null = null;
    onloadeddata: ((ev: Event) => unknown) | null = null;
    onloadedmetadata: ((ev: Event) => unknown) | null = null;
    onloadstart: ((ev: Event) => unknown) | null = null;
    onpause: ((ev: Event) => unknown) | null = null;
    onplay: ((ev: Event) => unknown) | null = null;
    onplaying: ((ev: Event) => unknown) | null = null;
    onratechange: ((ev: Event) => unknown) | null = null;
    onseeked: ((ev: Event) => unknown) | null = null;
    onseeking: ((ev: Event) => unknown) | null = null;
    ontimeupdate: ((ev: Event) => unknown) | null = null;
    onvolumechange: ((ev: Event) => unknown) | null = null;

    constructor(src?: string) {
        super();
        const ptr = src
            ? lib.symbols.audio_create(encodeCString(src))
            : lib.symbols.audio_create(null);

        ptrs.set(this, ptr!);
        registry.register(this, ptr, this);

        if (src !== undefined) {
            this.#src = src;
            this.#syncLoadState();
        }
    }

    #ptr(): bigint | Pointer | null {
        const ptr = ptrs.get(this);
        if (!ptr) {
            throw new DOMException("Audio instance has been destroyed", "InvalidStateError");
        }
        return ptr;
    }

    #emit(type: string): void {
        const event = new Event(type);
        const handler = (this as Record<string, unknown>)[`on${type}`];
        if (typeof handler === "function") {
            handler.call(this, event);
        }
        this.dispatchEvent(event);
    }

    #syncLoadState(): void {
        const ptr = this.#ptr();
        this.#emit("loadstart");

        if (lib.symbols.audio_get_has_error(ptr) || !this.#src) {
            this.#currentSrc = "";
            if (this.#src) {
                this.#error = new MediaError(
                    MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED,
                    `Failed to load audio source: ${this.#src}`
                );
                this.#emit("error");
            }
            return;
        }

        this.#error = null;
        this.#currentSrc = this.#src;
        this.#emit("durationchange");
        this.#emit("loadedmetadata");
        this.#emit("loadeddata");
        this.#emit("canplay");
        this.#emit("canplaythrough");

        if (this.#autoplay) {
            void this.play();
        }
    }

    #startPolling(): void {
        if (this.#pollTimer) return;
        this.#pollTimer = setInterval(() => {
            const ptr = ptrs.get(this);
            if (!ptr) {
                this.#stopPolling();
                return;
            }

            const now = lib.symbols.audio_get_current_time(ptr);
            if (now !== this.#lastReportedTime) {
                this.#lastReportedTime = now;
                this.#emit("timeupdate");
            }

            if (lib.symbols.audio_get_ended(ptr)) {
                this.#stopPolling();
                this.#emit("pause");
                this.#emit("ended");
            } else if (lib.symbols.audio_get_paused(ptr)) {
                this.#stopPolling();
            }
        }, 50);
    }

    #stopPolling(): void {
        if (this.#pollTimer) {
            clearInterval(this.#pollTimer);
            this.#pollTimer = null;
        }
    }

    // --- Source & Loading ---

    get src(): string {
        return this.#src;
    }

    set src(v: string) {
        this.#stopPolling();
        this.#src = String(v);
        lib.symbols.audio_set_src(this.#ptr(), encodeCString(this.#src));
        this.#syncLoadState();
    }

    get currentSrc(): string {
        return this.#currentSrc;
    }

    get preload(): PreloadMode {
        return this.#preload;
    }

    set preload(v: PreloadMode) {
        if (v === "none" || v === "metadata" || v === "auto" || v === "") {
            this.#preload = v;
        }
    }

    get crossOrigin(): string | null {
        return this.#crossOrigin;
    }

    set crossOrigin(v: string | null) {
        this.#crossOrigin = v;
    }

    get readyState(): number {
        return lib.symbols.audio_get_ready_state(this.#ptr());
    }

    get networkState(): number {
        if (!this.#src) return Audio.NETWORK_EMPTY;
        if (this.#error) return Audio.NETWORK_NO_SOURCE;
        return Audio.NETWORK_IDLE;
    }

    get error(): MediaError | null {
        return this.#error;
    }

    load(): void {
        this.#stopPolling();
        lib.symbols.audio_load(this.#ptr());
        this.#syncLoadState();
    }

    canPlayType(type: string): CanPlayTypeResult {
        const mime = type.toLowerCase().split(";")[0].trim();
        switch (mime) {
            case "audio/wav":
            case "audio/wave":
            case "audio/x-wav":
            case "audio/mpeg":
            case "audio/mp3":
            case "audio/flac":
            case "audio/x-flac":
            case "audio/ogg":
                return "probably";
            case "application/ogg":
                return "maybe";
            default:
                return "";
        }
    }

    // --- Playback Control ---

    async play(): Promise<void> {
        const ptr = this.#ptr();
        if (!this.#src) {
            throw new DOMException("The element has no supported sources.", "NotSupportedError");
        }

        const wasPaused = this.paused;
        const ok = lib.symbols.audio_play(ptr);
        if (!ok) {
            this.#error = new MediaError(
                MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED,
                `Failed to play source: ${this.#src}`
            );
            this.#emit("error");
            throw new DOMException("The element has no supported sources.", "NotSupportedError");
        }

        if (wasPaused) {
            this.#emit("play");
            this.#emit("playing");
        }
        this.#startPolling();
    }

    pause(): void {
        const wasPaused = this.paused;
        lib.symbols.audio_pause(this.#ptr());
        this.#stopPolling();
        if (!wasPaused) {
            this.#emit("pause");
        }
    }

    /** Non-standard convenience helper (resets to 0 and pauses) */
    stop(): void {
        const wasPaused = this.paused;
        lib.symbols.audio_stop(this.#ptr());
        this.#stopPolling();
        this.#lastReportedTime = 0;
        if (!wasPaused) {
            this.#emit("pause");
        }
    }

    fastSeek(time: number): void {
        this.currentTime = time;
    }

    // --- Timing & State ---

    get currentTime(): number {
        return lib.symbols.audio_get_current_time(this.#ptr());
    }

    set currentTime(seconds: number) {
        if (!Number.isFinite(seconds)) {
            throw new TypeError("Failed to set 'currentTime': The provided double value is non-finite.");
        }
        const ptr = this.#ptr();
        this.#emit("seeking");
        lib.symbols.audio_set_current_time(ptr, seconds);
        this.#lastReportedTime = lib.symbols.audio_get_current_time(ptr);
        this.#emit("timeupdate");
        this.#emit("seeked");
    }

    get duration(): number {
        return lib.symbols.audio_get_duration(this.#ptr());
    }

    get paused(): boolean {
        return Boolean(lib.symbols.audio_get_paused(this.#ptr()));
    }

    get ended(): boolean {
        return Boolean(lib.symbols.audio_get_ended(this.#ptr()));
    }

    get seeking(): boolean {
        return false;
    }

    // --- Audio Output & Modifiers ---

    get volume(): number {
        return lib.symbols.audio_get_volume(this.#ptr());
    }

    set volume(v: number) {
        if (!Number.isFinite(v)) {
            throw new TypeError("Failed to set 'volume': The provided double value is non-finite.");
        }
        if (v < 0 || v > 1) {
            throw new DOMException("Failed to set 'volume': The volume provided is outside the range [0, 1].", "IndexSizeError");
        }
        lib.symbols.audio_set_volume(this.#ptr(), v);
        this.#emit("volumechange");
    }

    get muted(): boolean {
        return Boolean(lib.symbols.audio_get_muted(this.#ptr()));
    }

    set muted(v: boolean) {
        lib.symbols.audio_set_muted(this.#ptr(), Boolean(v));
        this.#emit("volumechange");
    }

    get defaultMuted(): boolean {
        return this.#defaultMuted;
    }

    set defaultMuted(v: boolean) {
        this.#defaultMuted = Boolean(v);
        this.muted = this.#defaultMuted;
    }

    get loop(): boolean {
        return Boolean(lib.symbols.audio_get_loop(this.#ptr()));
    }

    set loop(v: boolean) {
        lib.symbols.audio_set_loop(this.#ptr(), Boolean(v));
    }

    get autoplay(): boolean {
        return this.#autoplay;
    }

    set autoplay(v: boolean) {
        this.#autoplay = Boolean(v);
        if (this.#autoplay && this.paused && this.#src) {
            void this.play();
        }
    }

    get playbackRate(): number {
        return lib.symbols.audio_get_playback_rate(this.#ptr());
    }

    set playbackRate(v: number) {
        if (!Number.isFinite(v)) {
            throw new TypeError("Failed to set 'playbackRate': The provided double value is non-finite.");
        }
        lib.symbols.audio_set_playback_rate(this.#ptr(), v);
        this.#emit("ratechange");
    }

    get defaultPlaybackRate(): number {
        return this.#defaultPlaybackRate;
    }

    set defaultPlaybackRate(v: number) {
        if (!Number.isFinite(v)) {
            throw new TypeError("Failed to set 'defaultPlaybackRate': The provided double value is non-finite.");
        }
        this.#defaultPlaybackRate = v;
    }

    get preservesPitch(): boolean {
        return this.#preservesPitch;
    }

    set preservesPitch(v: boolean) {
        this.#preservesPitch = Boolean(v);
    }

    /** Optional explicit cleanup before GC */
    dispose(): void {
        this.#stopPolling();
        const ptr = ptrs.get(this);
        if (ptr) {
            registry.unregister(this);
            ptrs.delete(this);
            lib.symbols.audio_destroy(ptr);
        }
    }
}