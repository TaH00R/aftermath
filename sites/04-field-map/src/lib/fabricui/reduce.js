// Added for Aftermath (not part of Fabric Kit). One answer to "should this move?" for every engine here.
// The page's own Reduce motion switch writes data-motion="reduce" or "full" on <html>; until it has,
// the system setting decides. The vendored engines read this in place of their own media queries.
let mq = null;
export const reduce = {
  get matches() {
    const page = document.documentElement.dataset.motion;
    return page ? page === "reduce" : (mq ??= matchMedia("(prefers-reduced-motion: reduce)")).matches;
  },
};
