type Listener = EventListenerOrEventListenerObject;

interface ListenerRecord {
	bubble: Set<Listener>;
	capture: Set<Listener>;
}

export class EventTargetEmitter extends EventTarget {
	#listeners = new Map<string, ListenerRecord>();
	
	#getCaptureFlag(options?: boolean | AddEventListenerOptions): boolean {
		return typeof options === "boolean" ? options : Boolean(options?.capture);
	}
	
	#getRecord(type: string): ListenerRecord {
		let record = this.#listeners.get(type);
		if (!record) {
			record = { bubble: new Set(), capture: new Set() };
			this.#listeners.set(type, record);
		}
		return record;
	}
	
	override addEventListener(
		type: string,
		callback: Listener | null,
		options?: boolean | AddEventListenerOptions
	): void {
		super.addEventListener(type, callback, options);
		if (!callback) return;
		
		const isCapture = this.#getCaptureFlag(options);
		const record = this.#getRecord(type);
		const targetSet = isCapture ? record.capture : record.bubble;
		
		// naturally ignores duplicates
		targetSet.add(callback);
		
		// Handle once:true autoremoval
		if (typeof options === "object" && options?.once) {
			const cleanup = () => {
				targetSet.delete(callback);
				this.#cleanupRecordIfEmpty(type, record);
			};
			super.addEventListener(type, cleanup, { capture: isCapture, once: true });
		}
		
		// Handle AbortSignal auto-removal
		if (typeof options === "object" && options?.signal) {
			options.signal.addEventListener(
				"abort",
				() => {
					targetSet.delete(callback);
					this.#cleanupRecordIfEmpty(type, record);
				},
				{ once: true }
			);
		}
	}
	
	override removeEventListener(
		type: string,
		callback: Listener | null,
		options?: boolean | EventListenerOptions
	): void {
		super.removeEventListener(type, callback, options);
		if (!callback) return;
		
		const record = this.#listeners.get(type);
		if (!record) return;
		
		const isCapture = this.#getCaptureFlag(options);
		const targetSet = isCapture ? record.capture : record.bubble;
		
		// Set.delete() is safe no op if the callback was never registered
		targetSet.delete(callback);
		this.#cleanupRecordIfEmpty(type, record);
	}
	
	#cleanupRecordIfEmpty(type: string, record: ListenerRecord): void {
		if (record.bubble.size === 0 && record.capture.size === 0) {
			this.#listeners.delete(type);
		}
	}
	
	listenerCount(eventName: string): number {
		const record = this.#listeners.get(eventName);
		if (!record) return 0;
		return record.bubble.size + record.capture.size;
	}

	hasListeners(eventName: string): boolean {
		return this.#listeners.has(eventName);
	}
}