import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { harvestLimits, STATE_LABEL, STATUS } from "@aftermath/showcase";
import { Button } from "@/components/fabricui/button";
import type { FoldMapHandle } from "@/components/fabricui/map";
import { Sheet } from "@/components/fabricui/sheet";
import { Switch, SwitchRow } from "@/components/fabricui/switch";
import { BUILT, CITY, FOOTER, MAP, NOT, OPENING, PLACES, SITE, sheetInWords, TOOLS, WAYS, type PlaceId } from "./copy";
import { Harvest, useHarvest } from "./Harvest";
import { MapSheet } from "./MapSheet";
import { Notice } from "./Notice";
import { Station, useStation } from "./Station";
import { AsText, Band, StateMark } from "./ui";
import { Wordmark } from "./Wordmark";

/** Can this browser draw WebGL? (`?nowebgl` answers no: a way to check the page without it.) */
function hasWebGL() {
  if (new URLSearchParams(location.search).has("nowebgl")) return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch { return false; }
}

const place = (id: PlaceId) => PLACES.find(p => p.id === id)!;

/** A small pin, for the row of the place the map's pin is on. */
const PinGlyph = () => (
  <svg viewBox="0 0 24 32" width="9" height="12" aria-hidden="true" className="ml-1.5 inline-block align-baseline">
    <path d="M12 31.2C12 31.2 2 19.6 2 12A10 10 0 0 1 22 12C22 19.6 12 31.2 12 31.2Z" fill="currentColor" />
  </svg>
);

/** Under the sheet: its key (the three build states from status.ts, and the three inks), and how to use it. */
function MapKey({ fold }: { fold: ReactNode }) {
  const ink = "mr-1.5 inline-block";
  return (
    <div className="mt-4 flex flex-wrap items-start justify-between gap-x-8 gap-y-3 text-[0.9375rem]">
      <div className="min-w-0 max-w-[46rem] flex-1 basis-[20rem]">
        <div className="flex gap-x-5">
          <h2 id="key-h" className="font-body text-[0.9375rem] font-medium tracking-normal">{MAP.key}</h2>
          <ul aria-labelledby="key-h" className="flex min-w-0 flex-wrap gap-x-6 gap-y-1 text-mid">
            {(["built", "in-progress", "planned"] as const).map(s => <li key={s}><StateMark state={s} /></li>)}
            <li><svg width="18" height="10" aria-hidden="true" className={ink}><path d="M1 5h16" stroke="var(--color-text)" strokeWidth="1.5" strokeDasharray="4 3" /></svg>{MAP.line}</li>
            <li><svg width="18" height="10" aria-hidden="true" className={ink}><path d="M1 7C5 0 9 10 17 3" fill="none" stroke="var(--color-scientific)" strokeWidth="1.6" /></svg>{MAP.water}</li>
            <li><svg width="18" height="10" aria-hidden="true" className={ink} fill="var(--color-recovery)"><path d="M2 1h2v2H2zM8 1h2v2H8zM14 1h2v2h-2zM2 6h2v2H2zM8 6h2v2H8zM14 6h2v2h-2z" /></svg>{MAP.terraces}</li>
          </ul>
        </div>
        <p className="mt-2.5 text-dim">{MAP.invented} {MAP.hint}</p>
      </div>
      {fold}
    </div>
  );
}

export function App() {
  const [webgl] = useState(hasWebGL);
  const [view, setView] = useState<"map" | "text">(() => (webgl ? "map" : "text"));
  // The switch starts where the system setting is. <html data-motion> is what the CSS and the engines read.
  const [calm, setCalm] = useState(() => {
    const on = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.documentElement.dataset.motion = on ? "reduce" : "full";
    return on;
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [shown, setShown] = useState<PlaceId>("fields");   // the place the sheet shows (it keeps it while it closes)
  const [pin, setPin] = useState<PlaceId>("fields");
  const [folded, setFolded] = useState(false);
  const [said, setSaid] = useState("");
  const map = useRef<FoldMapHandle>(null);
  const opener = useRef<HTMLElement | null>(null);
  const asText = view === "text";

  const say = useCallback((message: string) => setSaid(message), []);
  const harvest = useHarvest(say);
  const station = useStation(say);

  useEffect(() => { document.documentElement.dataset.motion = calm ? "reduce" : "full"; }, [calm]);
  // while a sheet is open the page behind it does not scroll (it is inert too: see below)
  useEffect(() => { document.documentElement.toggleAttribute("data-sheet-open", sheetOpen); }, [sheetOpen]);
  // a sheet has closed: the focus goes back to what opened it, or to the pin if that has gone
  useEffect(() => {
    if (sheetOpen) return;
    const from = opener.current;
    opener.current = null;
    if (!from) return;
    from.focus({ preventScroll: true });
    if (document.activeElement !== from) map.current?.focusPin();
  }, [sheetOpen]);

  const openSheet = (id: PlaceId) => {
    if (!sheetOpen) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPin(id);
    setShown(id);
    setSheetOpen(true);
  };
  /** Choose a place from the page: the pin goes there first, and the sheet opens when it lands. */
  const choose = (id: PlaceId) => {
    if (map.current && !folded) map.current.goTo(id, { choose: true });
    else openSheet(id);
  };
  // A click on the backdrop closes the sheet, unless it lands on another place on the map: then the sheet changes.
  const pickUnder = (e: MouseEvent) => {
    for (const b of document.querySelectorAll<HTMLElement>(".fmap__place")) {
      const r = b.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) continue;
      const id = b.dataset.place as PlaceId;
      setShown(id);
      setPin(id);
      map.current?.goTo(id, { choose: true });
      return true;
    }
    return false;
  };

  const planned = (id: PlaceId) => {
    // (the record's own line for the two crises that are designed and not built)
    const status = id === "nexus" ? undefined : STATUS.find(s => s.label.includes("Blackout"));
    return (
      <div className="inst flex flex-col gap-4">
        <p className="text-[1.0625rem]">{MAP.planned}</p>
        {status && <p className="note"><StateMark state={status.state} />. {status.label}. {status.note}</p>}
        <div>
          {asText
            ? <a className="fui-btn fui-btn--soft" href="#place-fields">{MAP.toFields}</a>
            : <Button variant="soft" onClick={() => choose("fields")}>{MAP.toFields}</Button>}
        </div>
      </div>
    );
  };
  const content: Record<PlaceId, ReactNode> = {
    fields: <Harvest h={harvest} />,
    station: <Station s={station} />,
    foundry: planned("foundry"),
    exchange: planned("exchange"),
    nexus: planned("nexus"),
  };

  return (
    <>
      <div id="page" inert={sheetOpen} className="overflow-x-clip">
        <a href="#content" className="sr-only-focusable fixed left-3 top-3 z-50 rounded-md bg-text px-4 py-2 font-medium text-obsidian no-underline">{SITE.skip}</a>

        <header className="border-b border-rule">
          <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 py-2.5 wide:px-8">
            <p className="text-[0.9375rem]"><StateMark state="in-progress" word={false} /> {OPENING.status}</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {webgl && (
                <Button
                  variant="ghost"
                  data-view-switch=""
                  onClick={() => { setSheetOpen(false); setView(asText ? "map" : "text"); say(asText ? "The map is shown." : "The page is shown as text."); }}
                >
                  {asText ? SITE.asScene : SITE.asText}
                </Button>
              )}
              <SwitchRow className="flex min-h-9 items-center gap-2.5 text-[0.9063rem]">
                <span id="calm-label">{SITE.reduceMotion}</span>
                <Switch aria-labelledby="calm-label" checked={calm} onCheckedChange={setCalm} />
              </SwitchRow>
            </div>
          </div>
        </header>

        <main id="content" tabIndex={-1} className="mx-auto max-w-[90rem] px-4 outline-none wide:px-8">
          {/* ---- the sheet and its margin: the title and the places beside it, the key under it ---- */}
          <div className="grid gap-x-10 gap-y-7 py-6 wide:grid-cols-[31rem_minmax(0,1fr)] wide:grid-rows-[auto_1fr] wide:py-8">
            <div className="flex flex-col items-start gap-5 wide:col-start-1 wide:row-start-1">
              <h1 className="text-[clamp(3.25rem,6.2vw,5.5rem)] leading-[0.95]"><Wordmark /></h1>
              <p className="max-w-[30rem] text-[1.25rem] leading-[1.45] text-pretty">{OPENING.premise}</p>
              {asText
                ? <a className="fui-btn fui-btn--primary fui-btn--lg" href="#place-fields">{OPENING.action}</a>
                : <Button variant="primary" size="lg" data-action="" onClick={() => choose("fields")}>{OPENING.action}</Button>}
            </div>

            {asText ? (
              <div className="max-w-[42rem] wide:col-start-2 wide:row-span-2 wide:row-start-1">
                {!webgl && <p className="mb-5 border-l-2 border-warning pl-4"><span aria-hidden="true">▲ </span>{SITE.noWebGL}</p>}
                <h2 className="text-[1.75rem] leading-tight">{MAP.wordsHeading}</h2>
                <div className="mt-3 flex flex-col gap-3 text-[1.0625rem] text-mid">{sheetInWords(harvestLimits.fields).map(p => <p key={p}>{p}</p>)}</div>
              </div>
            ) : (
              <div className="min-w-0 wide:col-start-2 wide:row-span-2 wide:row-start-1">
                <MapSheet map={map} folded={folded} onFolded={setFolded} onChoose={openSheet} onPlace={id => { setPin(id); say(`Pin on ${place(id).name}. ${STATE_LABEL[place(id).state]}.`); }} />
                <MapKey
                  fold={(
                    <Button variant="ghost" size="sm" data-fold="" onClick={() => { if (folded) void map.current?.open(); else void map.current?.close(); }}>
                      {folded ? MAP.unfold : MAP.fold}
                    </Button>
                  )}
                />
              </div>
            )}

            {/* the same places as a list: a button each here, a link each in the text view */}
            <div className="min-w-0 wide:col-start-1 wide:row-start-2">
              <h2 id="places-h" className="text-[1.25rem]">{MAP.places}</h2>
              <ul aria-labelledby="places-h" className="places mt-2.5">
                {PLACES.map(p => {
                  const ids = { "aria-labelledby": `pl-${p.id}-n pl-${p.id}-s`, "aria-describedby": `pl-${p.id}-l` };
                  const inner = (
                    <>
                      <span><StateMark state={p.state} word={false} /></span>
                      <span id={`pl-${p.id}-n`} className="place-row__name">{p.name}{!asText && pin === p.id && <><PinGlyph /><span className="sr-only"> (the pin is here)</span></>}</span>
                      <span id={`pl-${p.id}-s`} className="place-row__state">{STATE_LABEL[p.state]}</span>
                      <span id={`pl-${p.id}-l`} className="place-row__line">{p.line}</span>
                    </>
                  );
                  return (
                    <li key={p.id}>
                      {asText
                        ? <a className="place-row no-underline" href={`#place-${p.id}`} {...ids}>{inner}</a>
                        : <button type="button" className="place-row" data-place={p.id} {...ids} onClick={() => choose(p.id)}>{inner}</button>}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* ---- as text, every place is on the page, in the order of the list ---- */}
          {asText && (
            <AsText value={true}>
              {PLACES.map(p => (
                <section key={p.id} id={`place-${p.id}`} aria-labelledby={`place-${p.id}-h`} className="grid scroll-mt-4 gap-x-10 gap-y-4 border-t border-rule py-12 wide:grid-cols-[31rem_minmax(0,1fr)]">
                  <div>
                    <h2 id={`place-${p.id}-h`} className="text-[2.25rem] leading-tight">{p.name}</h2>
                    <p className="mt-2 max-w-[28rem] text-mid"><StateMark state={p.state} />. {p.line}</p>
                  </div>
                  <div className="min-w-0 max-w-[42rem]">{content[p.id]}</div>
                </section>
              ))}
            </AsText>
          )}

          <Band id="city" heading={CITY.heading}>
            <p>{OPENING.premiseLong}</p>
          </Band>

          <Band id="ways" heading={WAYS.heading}>
            <div className="flex flex-col gap-4">
              {WAYS.text.map(p => <p key={p}>{p}</p>)}
              <p><StateMark state="in-progress" />. {WAYS.modesLead} {WAYS.modes.join(", ")}. {WAYS.modesTail}</p>
              <p className="text-mid">{WAYS.here}</p>
            </div>
          </Band>

          <Band id="tools" heading={TOOLS.heading}>
            <ul className="ruled">
              {TOOLS.items.map(t => (
                <li key={t.name} className="grid gap-x-6 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)]">
                  <div>
                    <h3 className="text-[1.25rem]">{t.name}</h3>
                    <p className="text-[0.9375rem] text-mid"><StateMark state={t.state} /></p>
                  </div>
                  <p className="text-mid">{t.line}</p>
                </li>
              ))}
            </ul>
          </Band>

          <Band id="built" heading={BUILT.heading}>
            <ul className="ruled">
              {STATUS.map(s => (
                <li key={s.label} className="grid gap-x-6 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)]">
                  <p className="text-[0.9375rem]"><StateMark state={s.state} /></p>
                  <div>
                    <h3 className="font-body text-[1.0625rem] font-medium tracking-normal">{s.label}</h3>
                    <p className="text-mid">{s.note}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Band>

          <Band id="not" heading={NOT.heading}>
            <ul className="ruled">{NOT.items.map(n => <li key={n}>{n}</li>)}</ul>
          </Band>

          <Band id="credits" heading={FOOTER.credits}>
            <Notice />
          </Band>
        </main>

        <footer className="border-t border-rule">
          <div className="mx-auto flex max-w-[90rem] flex-wrap items-baseline justify-between gap-x-10 gap-y-3 px-4 py-8 text-[0.9375rem] text-mid wide:px-8">
            <Wordmark className="text-[1.375rem] text-text" />
            <ul className="flex flex-wrap gap-x-8 gap-y-1">{FOOTER.lines.map(l => <li key={l}>{l}</li>)}</ul>
            <a href="#credits">{FOOTER.credits}</a>
          </div>
        </footer>
      </div>

      {/* the one live region: the pin's place, a run's result, the model's reading */}
      <p role="status" aria-live="polite" className="sr-only">{said}</p>

      {!asText && (
        <AsText value={false}>
          <Sheet
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
            onBackdrop={pickUnder}
            resetKey={shown}
            closeLabel={MAP.close}
            title={place(shown).name}
            description={<><StateMark state={place(shown).state} />. {place(shown).line}</>}
          >
            {content[shown]}
          </Sheet>
        </AsText>
      )}
    </>
  );
}
