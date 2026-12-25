// Bundler entry for authored content (browser builds import this; Node tooling reads the folders directly).
// Vite finds every JSON file in these folders, so a new file needs no edit here. Files are read in sorted order, as on disk.
const files = import.meta.glob<unknown[]>(["./concepts/*.json", "./scenarios/*.json", "./misconceptions/*.json", "./interventions/*.json", "./assessments/*.json", "./causes/*.json"], {
  eager: true,
  import: "default",
});
const folder = (name: string): unknown[] =>
  Object.keys(files)
    .filter((path) => path.startsWith(`./${name}/`))
    .sort()
    .flatMap((path) => files[path]!);

/** What a learner can claim is holding an object back. Read as it is: nothing in it needs resolving. */
export const rawCauses = folder("causes");

/** Unresolved content: pass to resolveBundle() from @aftermath/simulation before use. */
export const rawContent = {
  concepts: folder("concepts"),
  scenarios: folder("scenarios"),
  misconceptions: folder("misconceptions"),
  interventions: folder("interventions"),
  assessments: folder("assessments"),
};
