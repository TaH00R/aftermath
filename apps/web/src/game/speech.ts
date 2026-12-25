// Reading a screen aloud with the browser's own speech. It starts only when the player asks, and nothing depends on it.

/** Parts that are controls or pictures, not something to read out. */
const SKIP = "button, input, select, textarea, canvas, svg, figure, [aria-hidden='true'], [hidden], .am3-scene, script, style";
const BLOCK = "h1, h2, h3, h4, p, li, dt, dd, legend, caption, th, td, summary, figcaption";

/** The words of an element, a sentence or so at a time: some browsers stop speaking in the middle of a long text. */
export function sentencesOf(root: Element): string[] {
  const out: string[] = [];
  const read = (el: Element): void => {
    if (el.matches(SKIP)) return;
    if (!el.matches(BLOCK) || [...el.children].some((c) => c.matches(BLOCK) || c.querySelector(BLOCK))) return void [...el.children].forEach(read);
    const copy = el.cloneNode(true) as Element;
    copy.querySelectorAll(SKIP).forEach((x) => x.remove());
    const text = (copy.textContent ?? "").replace(/[●◆▲○]/g, "").replace(/\s+/g, " ").trim();
    if (text) out.push(...text.split(/(?<=[.!?])\s+/));
  };
  read(root);
  return out;
}

export const canSpeak = (): boolean => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";

/** Speak the sentences in order. `done` is called once, at the end or when stopped. Returns a function that stops. */
export function speak(sentences: readonly string[], done: () => void): () => void {
  const synth = window.speechSynthesis;
  let over = false;
  const finish = (): void => {
    if (over) return;
    over = true;
    done();
  };
  synth.cancel();
  // A voice on the device keeps the text on the device. Without one in English, the browser's default is used.
  const voices = synth.getVoices().filter((v) => v.lang.startsWith("en"));
  const voice = voices.find((v) => v.localService) ?? voices[0];
  sentences.forEach((text, i) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en";
    if (voice) u.voice = voice;
    if (i === sentences.length - 1) u.onend = finish;
    u.onerror = finish;
    synth.speak(u);
  });
  if (sentences.length === 0) finish();
  return () => {
    finish();
    synth.cancel();
  };
}
