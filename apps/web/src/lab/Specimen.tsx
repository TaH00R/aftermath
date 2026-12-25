// A specimen sheet for whoever draws a design: every kit component, in compositions close to the real
// screens, with invented but plausible numbers. Open it with ?specimen. It is not part of the game.
import { useState } from "react";
import "../screens/frame.css";
import {
  Button, Callout, CheckField, ChoiceList, DataTable, Dialog, Disclosure, EmptyState, ErrorState, IconButton, KeyHint, LinkButton, Meter, NumberField, Panel,
  ProbabilityBar, RangeField, Readout, Section, StatusTag, Stepper, Steps, Switch, Tabs, TargetMeter, TextField, Timeline, Toolbar,
} from "../ui/kit/index.js";

const SURE = [
  { value: "low", label: "Low", description: "A guess." },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High", description: "I worked it out." },
] as const;

export default function Specimen() {
  const [water, setWater] = useState<number | null>(330);
  const [compost, setCompost] = useState<number | null>(5);
  const [guess, setGuess] = useState<number | null>(null);
  const [flow, setFlow] = useState(60);
  const [sure, setSure] = useState<"low" | "medium" | "high" | null>("medium");
  const [worked, setWorked] = useState(true);
  const [motion, setMotion] = useState(false);
  const [name, setName] = useState("Share by need");
  const [tab, setTab] = useState("table");
  const [asking, setAsking] = useState(false);
  return (
    <div className="frame">
      <header className="frame__bar">
        <p className="frame__brand">Aftermath</p>
        <div className="frame__loop">
          <Steps label="Where you are in this district" steps={["Crisis", "Archive's review", "Second attempt", "Transfer", "Restored"]} current={1} />
        </div>
        <nav className="frame__nav" aria-label="Game">
          <Button>City</Button>
          <Button>Mirror</Button>
          <Button>Settings</Button>
        </nav>
      </header>
      <main className="frame__main">
        <div className="screen">
          <header className="screen__head">
            <h1 className="screen__title">Specimen: every component</h1>
            <p className="screen__lede">The settlement's last reservoir holds 1,000 litres for the growing season. Three terraces need different amounts of water, and one is short of nutrients.</p>
          </header>

          <div style={{ display: "grid", gap: "var(--k-space-5)", gridTemplateColumns: "repeat(auto-fit, minmax(min(24rem, 100%), 1fr))", alignItems: "start" }}>
            <Panel title="Readings" actions={<Button icon="reset">Start over</Button>}>
              <Section title="Reservoir">
                <Meter label="Reservoir" value={640} max={1000} unit="L" unitLabel="litres" />
                <Readout label="Harvest" value={1668} unit="kg" unitLabel="kilograms" size="lg" />
                <Readout label="State fingerprint" value="8a24c0092baee20d" />
              </Section>
              <Section title="Need against supply">
                <TargetMeter label="Terrace A water" value={333} target={200} max={600} unit="L" unitLabel="litres" />
                <TargetMeter label="Terrace B water" value={300} target={300} max={600} unit="L" unitLabel="litres" />
                <TargetMeter label="Lowland C water" value={334} target={500} max={600} unit="L" unitLabel="litres" />
              </Section>
              <Section title="States">
                <p style={{ display: "flex", flexWrap: "wrap", gap: "var(--k-space-3)" }}>
                  <StatusTag status="ok">● Thriving</StatusTag>
                  <StatusTag status="warning">◆ Stabilizing</StatusTag>
                  <StatusTag status="critical">▲ Failing</StatusTag>
                  <StatusTag status="inactive">○ Waiting</StatusTag>
                </p>
              </Section>
            </Panel>

            <Panel title="Your plan">
              <Section title="Terrace B">
                <Stepper label="Water for Terrace B" unit="L" unitLabel="litres" min={0} max={1000} step={10} value={water} onChange={setWater} hint="Needs 300 L for a full harvest." />
                <Stepper label="Compost for Terrace B" unit="units" min={0} max={15} value={compost} onChange={setCompost} error={compost !== null && compost > 10 ? "Only 10 compost units are left in the store." : undefined} />
              </Section>
              <Section title="Your prediction">
                <NumberField label="Total harvest" unit="kg" unitLabel="kilograms" min={0} value={guess} onChange={setGuess} />
                <ChoiceList legend="How sure are you?" options={SURE} value={sure} onChange={setSure} />
                <RangeField label="Water for the test bed" unit="L" unitLabel="litres" min={0} max={150} step={10} value={flow} onChange={setFlow} />
                <TextField label="Name this plan" value={name} onChange={(e) => setName(e.currentTarget.value)} />
                <CheckField label="Show the worked example first" description="Its check question then counts as assisted." checked={worked} onChange={setWorked} />
                <Switch label="Reduce motion" description="Things appear in their new state at once." checked={motion} onChange={setMotion} />
              </Section>
              <Section title="Run the season">
                <Toolbar label="Season controls">
                  <Button variant="primary" icon="run">
                    Run the season
                  </Button>
                  <Button icon="step">Step one tenth</Button>
                  <Button variant="danger">Erase everything</Button>
                  <Button busy>Running</Button>
                  <Button disabled>Not available</Button>
                  <IconButton icon="close" label="Close" />
                  <LinkButton href="#about">About Aftermath</LinkButton>
                </Toolbar>
                <p>
                  Send with <KeyHint keys="Enter" />, go back with <KeyHint keys={["Shift", "Tab"]} />.
                </p>
              </Section>
            </Panel>

            <Panel title="Archive's review">
              <Section title="What might explain it">
                <ProbabilityBar explanation="Equal shares seem fair" p={0.7} description="Giving every field the same amount may have seemed fairest, even though their needs differ." />
                <ProbabilityBar explanation="More water always helps" p={0.14} />
                <ProbabilityBar explanation="The instructions were unclear" p={0.04} />
              </Section>
              <Section title="Notes">
                <Callout tone="note">
                  <p>This is about one season and the evidence from it. It is not a judgement of you.</p>
                </Callout>
                <Callout tone="caution">
                  <p>If you ask Archive to explain the plan, this season counts as assisted.</p>
                </Callout>
                <Callout tone="model">
                  <p>Water above what a field needs runs off. Real soil holds some of it.</p>
                </Callout>
                <Disclosure summary="Every explanation I am weighing">
                  <p>Seven explanations start from authored priors. Each piece of evidence moves them by an authored likelihood table.</p>
                </Disclosure>
              </Section>
              <Section title="When there is nothing, and when something stopped">
                <EmptyState title="No runs to compare yet" next="Run the season once, then change one decision." action={<Button>Go to the season</Button>} />
                <ErrorState title="The plan was not accepted" detail="allocate: 1,200 L is more than the 1,000 L the reservoir holds." next="Lower one amount, then run again." />
              </Section>
            </Panel>

            <Panel title="Echo">
              <Timeline
                label="Two runs of the season"
                shared={[
                  { label: "Looked at Terrace B", detail: "Before the season" },
                  { label: "Predicted a total harvest of 1,900 kg" },
                ]}
                branches={[
                  { name: "Your season", entries: [{ label: "Gave every terrace a third of the water" }, { label: "Spread the compost evenly" }], outcome: "1,668 kg. Two goals not met." },
                  { name: "What if", entries: [{ label: "Gave each terrace what it needs" }, { label: "Put all the compost on Terrace B" }], outcome: "2,000 kg. Every goal met." },
                ]}
              />
              <Tabs
                label="Views of the comparison"
                value={tab}
                onChange={setTab}
                tabs={[
                  {
                    id: "table",
                    label: "Table",
                    content: (
                      <DataTable
                        caption="Harvest by terrace in each run"
                        rowHeader="Terrace"
                        columns={[
                          { key: "need", header: "Water need", numeric: true },
                          { key: "yours", header: "Your season", numeric: true },
                          { key: "whatif", header: "What if", numeric: true },
                        ]}
                        rows={[
                          { key: "a", header: "Terrace A", cells: { need: "200 L", yours: "400 kg", whatif: "400 kg" } },
                          { key: "b", header: "Terrace B", cells: { need: "300 L", yours: "400 kg", whatif: "600 kg" } },
                          { key: "c", header: "Lowland C", cells: { need: "500 L", yours: "668 kg", whatif: "1,000 kg" } },
                        ]}
                      />
                    ),
                  },
                  { id: "words", label: "In words", content: <p>Lowland C had 334 of the 500 litres it needs, so it grew two thirds of a full harvest. Terrace A had more than it could use.</p> },
                ]}
              />
              <Button onClick={() => setAsking(true)}>Open a dialog</Button>
              <Dialog
                open={asking}
                onClose={() => setAsking(false)}
                title="Start the season over?"
                actions={
                  <>
                    <Button onClick={() => setAsking(false)}>Keep my plan</Button>
                    <Button variant="danger" onClick={() => setAsking(false)}>
                      Start over
                    </Button>
                  </>
                }
              >
                <p>Your plan and your prediction will be cleared. What Archive has already recorded stays.</p>
              </Dialog>
            </Panel>
          </div>
        </div>
      </main>
    </div>
  );
}
