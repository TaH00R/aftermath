export class GooSliderEngine {
    constructor(parts: {
        root: HTMLElement;
        track: HTMLElement;
        fill: HTMLElement;
        knob: HTMLElement;
        drop: HTMLElement;
        num: HTMLElement;
        handle: HTMLElement;
        /** The native range input: it holds the value, the focus and the keys. */
        input: HTMLInputElement;
    }, options?: {
        min?: number;
        max?: number;
        value?: number;
        onChange?: (value: number) => void;
    });
    value: number;
    /** stop everything (call when the slider leaves the page) */
    destroy(): void;
    /** new limits (keeps the value inside them) */
    setRange(min: number, max: number): void;
    /** silent: a value set from code (onChange isn't told). */
    set(v: number, options?: { glide?: boolean; silent?: boolean }): void;
}
