import { NAME } from "./copy";

/**
 * The name, set in type. The logo and the mascot are being designed elsewhere: when there is a
 * mark, swap it in here and keep the name as its text alternative. (The map prints the name too,
 * as plain text from the same constant: see MapSheet.tsx.)
 */
export function Wordmark({ className }: { className?: string }) {
  return <span className={["font-head font-medium tracking-[-0.03em]", className].filter(Boolean).join(" ")}>{NAME}</span>;
}
