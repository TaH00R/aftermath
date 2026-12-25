import { ClothDrop } from "./cloth-drop";

export class Sheet {
    constructor(root: HTMLElement, options: {
        trigger?: HTMLElement | null;
        backdrop: HTMLElement;
        onClose?: (reason: string) => void;
        /** A click on the backdrop. Return true to keep the sheet open. */
        onBackdrop?: (e: MouseEvent) => boolean | void;
    });
    veil: ClothDrop;
    readonly isOpen: boolean;
    open(): void;
    close(reason?: string): void;
}
