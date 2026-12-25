// The project voice as a check. The tests in this folder run every string and every wording function's
// output through it. Screens do not import this file. The rules are those of sites/shared/copy.md and of
// docs/design/voice.md: what Archive may never say about a person is written here so that a test fails
// before a learner reads it.

/** Words the copy deck leaves out. */
export const BANNED_WORDS = [
  "revolutionary", "seamless", "powerful", "unlock", "empower", "journey", "cutting-edge", "AI-powered",
  "next-generation", "game-changing", "reimagine", "elevate", "supercharge", "immersive", "intuitive",
] as const;

interface Rule {
  problem: string;
  test: RegExp;
}

const word = (w: string): string => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const RULES: readonly Rule[] = [
  { problem: "em dash or en dash", test: /[—–]/ },
  { problem: "exclamation mark", test: /!/ },
  { problem: "banned word", test: new RegExp(`\\b(?:${BANNED_WORDS.map(word).join("|")})(?:s|ed|ing|ment)?\\b`, "i") },
  // A sentence about what the person is, rather than about the task or the evidence.
  { problem: "claim about the person", test: /\byou(?:'re| are)\b/i },
  { problem: "claim about the person", test: /\byou (?:seem|tend|lack|struggle|failed)\b/i },
  { problem: "claim about the person", test: /\byour (?:ability|abilities|intelligence|level|skills?|talent|weakness(?:es)?|strengths?|potential|learning style)\b/i },
  { problem: "label for a person", test: /\b(?:smart|clever|intelligent|gifted|talented|lazy|careless|stupid|dumb|genius|slow|bright|weak|struggling)\b/i },
  { problem: "names a disability", test: /\b(?:disab\w*|dyslex\w*|adhd|autis\w*|impair\w*|disorder|deficit)\b/i },
  { problem: "built as \"it is not X, it is Y\"", test: /\b(?:is|are|was|were) not\b[^.!?]*[,;]\s*(?:it|this|that|they|those)\s+(?:is|are|was|were)\b/i },
  { problem: "a value is missing from the sentence", test: /\b(?:undefined|NaN|null)\b|\[object / },
  { problem: "stray white space", test: /^\s|\s$|\s{2,}/ },
];

/** Every voice rule a string breaks. Empty when it breaks none. */
export function voiceProblems(text: string): string[] {
  return RULES.filter((r) => r.test.test(text)).map((r) => r.problem);
}

/**
 * Words that may carry a capital inside a sentence: names of things in the game, keys, and abbreviations.
 * Everything else is sentence case.
 */
export const PROPER_NOUNS = new Set([
  "Aftermath", "Archive", "Mirror", "Echo", "Settings", "About", "Fields", "Foundry", "Exchange", "Nexus", "Harvest", "Blackout",
  "Tab", "Shift", "Enter", "Space", "Escape", "Arrow", "I", "L", "Bayesian", "ConstructEd", "WCAG", "AA", "AI", "Developing",
]);

/** Words inside a string that carry a capital they should not. Empty when the string is in sentence case. */
export function capitalProblems(text: string): string[] {
  const out: string[] = [];
  // A capital is expected at the start, after a full stop, colon, question mark or middle dot, and after an opening quote.
  const words = text.matchAll(/(^|[.:?·]\s+|[“"(]|\s)([A-Z][A-Za-z']*)/g);
  for (const m of words) {
    const before = m[1] ?? "";
    const w = (m[2] ?? "").replace(/'s$/, "");
    const sentenceStart = before === "" || /[.:?·]\s+$/.test(before) || /[“"(]$/.test(before);
    if (m.index === 0 || sentenceStart) continue;
    if (!PROPER_NOUNS.has(w) && !/^[A-Z0-9]+$/.test(w)) out.push(w);
  }
  return out;
}
