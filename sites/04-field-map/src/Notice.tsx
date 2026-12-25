import type { ReactNode } from "react";
import notice from "../NOTICE.md?raw";

// An address becomes a link (nothing is fetched: it is followed only when someone chooses it),
// `code` stays code, and a licence text the build copied beside the page is a link to that file.
const linked = (text: string): ReactNode[] =>
  text.split(/(https?:\/\/[^\s)`]*[^\s).,`]|`[^`]+`)/).map((part, i) => {
    if (i % 2 === 0) return part;
    if (!part.startsWith("`")) return <a key={i} href={part} rel="noreferrer">{part}</a>;
    const code = part.slice(1, -1);
    return /^licences\/[\w-]+\.txt$/.test(code) ? <a key={i} href={code}>{code}</a> : <code key={i}>{code}</code>;
  });

// The file keeps to four kinds of block: "## heading", "- item" lists, "> quote" and paragraphs.
function Block({ text }: { text: string }) {
  const lines = text.split("\n");
  if (text.startsWith("- ")) {
    // an item runs on over indented lines
    const items = text.split(/\n(?=- )/).map(item => item.slice(2).replace(/\n\s+/g, " "));
    return <ul className="list-disc">{items.map((item, j) => <li key={j}>{linked(item)}</li>)}</ul>;
  }
  if (lines.every(l => l.startsWith(">"))) return <blockquote>{linked(lines.map(l => l.replace(/^> ?/, "")).join(" "))}</blockquote>;
  return <p>{linked(lines.join(" "))}</p>;
}

/**
 * NOTICE.md on the page, so the credits a visitor reads are the file itself.
 * What comes before the first "## " is shown; each "## " part folds under its heading.
 */
export function Notice() {
  const [intro = "", ...parts] = notice.trim().split(/\n(?=## )/);
  return (
    <div className="notice">
      {intro.trim().split(/\n{2,}/).slice(1).map((b, i) => <Block key={i} text={b} />)   /* (the first block is the file's own title) */}
      {parts.map(part => {
        const [heading = "", ...blocks] = part.trim().split(/\n{2,}/);
        return (
          <details key={heading}>
            <summary><h3>{heading.slice(3)}</h3></summary>
            {blocks.map((b, i) => <Block key={i} text={b} />)}
          </details>
        );
      })}
    </div>
  );
}
