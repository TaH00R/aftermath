import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { harvestLimits, STATE_LABEL, STATE_SYMBOL } from "@aftermath/showcase";
import { FoldMap, type FoldMapHandle, type MapKeyRow, type MapLabel } from "@/components/fabricui/map";
import { reduce } from "@/lib/fabricui/reduce";
import { MAP, NAME, OPENING, PLACES, SURVEY_LINE, type PlaceId } from "./copy";

const places = PLACES.map(p => ({
  id: p.id, name: p.name, state: p.state, x: p.x, y: p.y, side: p.side,
  kind: `${STATE_SYMBOL[p.state]} ${STATE_LABEL[p.state]}`,
  note: p.line,
}));

// What the sheet names besides the places. The terraces take their letters from the engine's field names
// ("Terrace A" -> "A"), beside plots the engine's needs set the width of (map-engine.js, PLOTS).
const labels: MapLabel[] = [
  { text: MAP.reservoir, x: 474, y: 42 },
  ...harvestLimits.fields.map((f, i) => ({ text: f.name.split(" ").at(-1) ?? f.name, x: [494, 518, 566][i] ?? 0, y: [119, 147, 175][i] ?? 0, tone: "crop" as const })),
];

const mapKey: MapKeyRow[] = [
  ...(["built", "in-progress", "planned"] as const).map(mark => ({ mark, label: STATE_LABEL[mark] })),
  { mark: "line", label: MAP.line },
  { mark: "water", label: MAP.water },
  { mark: "crop", label: MAP.terraces },
];

/**
 * The survey sheet on its table. The table sets the sheet's size; the sheet is rebuilt when that
 * changes. It unfolds once, the first time it is ready, and lies open from then on unless it is folded.
 */
export function MapSheet({ map, folded, onFolded, onPlace, onChoose }: {
  map: RefObject<FoldMapHandle | null>;
  folded: boolean;
  onFolded: (folded: boolean) => void;
  onPlace: (id: PlaceId) => void;
  onChoose: (id: PlaceId) => void;
}) {
  const table = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const unfolded = useRef(false);

  useLayoutEffect(() => {
    const el = table.current!;
    let timer = 0;
    const measure = () => setWidth(Math.round(el.clientWidth));
    measure();
    const ro = new ResizeObserver(() => { clearTimeout(timer); timer = window.setTimeout(measure, 160); });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(timer); };
  }, []);

  return (
    <div ref={table} className="map-table">
      {width > 0 && (
        <FoldMap
          ref={map}
          width={width}
          places={places}
          labels={labels}
          trail={SURVEY_LINE}
          title={NAME}
          kind={MAP.kind}
          label={MAP.label}
          note={OPENING.status}
          keyTitle={MAP.key}
          mapKey={mapKey}
          openLabel={MAP.open}
          // with reduced motion, or once it has been unfolded, it starts open: no fold to watch again
          startOpen={!folded && (reduce.matches || unfolded.current)}
          onReady={() => { if (!folded) { unfolded.current = true; void map.current?.open(); } }}
          onOpenChange={open => onFolded(!open)}
          onPlace={id => onPlace(id as PlaceId)}
          onChoose={id => onChoose(id as PlaceId)}
        />
      )}
    </div>
  );
}
