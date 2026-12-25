import { useId, type KeyboardEvent, type ReactNode } from "react";
import "../../styles/index.js";
import "./tabs.css";

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
}

export interface TabsProps {
  /** Names the set of tabs for assistive technology: "Views of the plan". */
  label: string;
  tabs: TabItem[];
  /** The id of the open tab. */
  value: string;
  onChange: (id: string) => void;
}

/**
 * A few views of the same thing, one shown at a time. Tab moves to the open tab and then into its
 * panel; Left, Right, Home and End move between tabs and open the one they land on. Every panel
 * stays mounted, so what the learner typed in one is still there when they come back.
 * <Tabs label="Views of the plan" tabs={views} value={view} onChange={setView} />
 */
export function Tabs({ label, tabs, value, onChange }: TabsProps) {
  const id = useId();
  const open = tabs.some((tab) => tab.id === value) ? value : tabs[0]?.id;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const at = tabs.findIndex((tab) => tab.id === open);
    const last = tabs.length - 1;
    const moves: Record<string, number> = { ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at <= 0 ? last : at - 1, Home: 0, End: last };
    const to = moves[event.key];
    const next = to === undefined ? undefined : tabs[to];
    if (!next) return;
    event.preventDefault();
    onChange(next.id);
    document.getElementById(`${id}-tab-${next.id}`)?.focus();
  }

  return (
    <div className="k-tabs">
      <div className="k-tabs__list" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${id}-tab-${tab.id}`}
            className="k-tab"
            aria-selected={tab.id === open}
            aria-controls={`${id}-panel-${tab.id}`}
            tabIndex={tab.id === open ? 0 : -1}
            data-label={tab.label}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`${id}-panel-${tab.id}`} className="k-tabs__panel" aria-labelledby={`${id}-tab-${tab.id}`} hidden={tab.id !== open} tabIndex={0}>
          {tab.content}
        </div>
      ))}
    </div>
  );
}
