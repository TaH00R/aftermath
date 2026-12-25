// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { sentencesOf } from "./speech.js";

const page = (html: string): Element => {
  const el = document.createElement("div");
  el.innerHTML = html;
  return el;
};

describe("what is read aloud", () => {
  it("reads headings, text and list items in order, a sentence at a time, and no controls or pictures", () => {
    const el = page('<h2>Briefing</h2><p>Two yards are dark. The link adds 45.5 kW.</p><button>Close</button><ul><li><span aria-hidden="true">●</span> ▲ Not met</li></ul><figure><p>A drawing</p></figure>');
    expect(sentencesOf(el)).toEqual(["Briefing", "Two yards are dark.", "The link adds 45.5 kW.", "Not met"]);
  });
  it("reads a nested list once", () => {
    expect(sentencesOf(page("<ul><li><p>One.</p><p>Two.</p></li></ul>"))).toEqual(["One.", "Two."]);
  });
});
