// The name, set in type. This is the one place the page chrome takes it from: vite.config.ts writes
// `markup` wherever a page has <!--BRAND-->. To use a mark, change `markup` here (for example to an
// inline SVG with the name as its text alternative) and nothing else. No logo is designed in this folder.
export const BRAND = {
  name: "Aftermath",
  markup: '<span class="brand__name">Aftermath</span>',
};
