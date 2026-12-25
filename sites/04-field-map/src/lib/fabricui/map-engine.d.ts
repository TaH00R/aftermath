export type FoldMapPlace = {
    id: string;
    /** The full name, for the card and for assistive technology. */
    name: string;
    /** The name printed on the sheet, when the full one is too long for it. */
    short?: string;
    /** What it is and how far built, in words. */
    kind: string;
    /** Sets the mark printed at the place. */
    state: "built" | "in-progress" | "planned";
    /** On the 600 × 400 sheet. */
    x: number;
    y: number;
    /** A line or two for its card. */
    note: string;
    /** Put the name on the left of its mark. */
    side?: "left";
};

export type FoldMapKeyRow = {
    mark: "built" | "in-progress" | "planned" | "line" | "water" | "crop";
    label: string;
};

export type FoldMapLabel = {
    text: string;
    /** On the 600 × 400 sheet. */
    x: number;
    y: number;
    /** "crop" prints it in the terraces' ink; the default is the water's. */
    tone?: "crop";
};

export type FoldMapOptions = {
    places: FoldMapPlace[];
    /** Names printed besides the places (water, the terraces). Not exposed to assistive technology. */
    labels?: FoldMapLabel[];
    /** Place ids in order, drawn as a dashed line through them. */
    trail?: string[];
    /** Printed on the sheet and on its cover. */
    title?: string;
    /** Printed under the title. */
    kind?: string;
    /** The region's accessible name. Defaults to the title. */
    label?: string;
    /** Printed on the sheet's back. */
    note?: string;
    keyTitle?: string;
    key?: FoldMapKeyRow[];
    /** The button on a place's card. */
    openLabel?: string;
    /** Lie open from the start, with no fold. */
    startOpen?: boolean;
    onChange?: (open: boolean) => void;
    /** The pin came to rest on a place without opening it. */
    onPlace?: (id: string) => void;
    /** A place was chosen: clicked, or opened from the pin or its card. */
    onChoose?: (id: string) => void;
};

export class FoldMap {
    static W: number;
    static H: number;
    static S: number;
    /** Set the sheet's width before a map is built (3:2, whole px). */
    static size(width: number): void;
    static elevation(x: number, y: number): number;
    constructor(root: HTMLElement, options: FoldMapOptions);
    root: HTMLElement;
    ready: Promise<void>;
    readonly isOpen: boolean;
    /** The pin's button. */
    drop: HTMLButtonElement;
    /** The folded packet's button. */
    packet: HTMLButtonElement;
    open(): Promise<void>;
    close(): Promise<void>;
    /** Move the pin to a place. With choose, onChoose is called once it has landed. */
    goTo(id: string, options?: { choose?: boolean }): void;
    destroy(): void;
}
