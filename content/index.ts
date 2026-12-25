// Bundler entry for authored content (browser builds import this; Node tooling reads the folders directly).
// Vite finds every JSON file in the five folders, so a new file needs no edit here. Files are read in sorted order, as on disk.
const files = import.meta.glob<unknown[]>(["./concepts/*.json", "./scenarios/*.json", "./misconceptions/*.json", "./interventions/*.json", "./assessments/*.json"], {
  eager: true,
  import: "default",
});
const folder = (name: string): unknown[] =>
  Object.keys(files)
    .filter((path) => path.startsWith(`./${name}/`))
    .sort()
    .flatMap((path) => files[path]!);

/** Unresolved content: pass to resolveBundle() from @aftermath/simulation before use. */
export const rawContent = {
  concepts: folder("concepts"),
  scenarios: folder("scenarios"),
  misconceptions: folder("misconceptions"),
  interventions: folder("interventions"),
  assessments: folder("assessments"),
};
