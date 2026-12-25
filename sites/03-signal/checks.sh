#!/bin/sh
# Every capture and automated check for this site, in one place.
# Run it on the build machine, from this folder, after `pnpm build`:
#
#   sh checks.sh
#
# Images and reports go to shots/ (not committed). Each capture waits 2.5 s, because the figures are
# drawn by software WebGL there. The checks support a look at the images. They do not replace it.
set -u
failed=0
shot() {
  echo
  echo "== $*"
  node ../../tools/shot.mjs --serve dist --out shots --wait 2500 --strict "$@" || failed=$((failed + 1))
}

# Scripts for --eval. Each one only works the page's own controls.
plan() { echo "document.querySelectorAll('[data-plan]')[$1].click()"; }
USE_RUN="document.querySelector('#diagnosis .actions button').click()"
ANSWERS="var add = document.querySelectorAll('#mastery .answers button'); [0, 1, 2, 0, 0].forEach(function (i) { add[i].click(); })"
AS_TEXT="document.querySelector('[data-action=view]').click()"
TURN="var t = document.querySelector('[data-turn]'); t.value = 45; t.dispatchEvent(new Event('input'))"
GUESS="document.querySelector('#harvest-guess').value = 1900"
TOO_MUCH="document.querySelectorAll('#harvest-instrument .field__water input[type=number]').forEach(function (i) { i.value = 600; i.dispatchEvent(new Event('input', { bubbles: true })); }); document.querySelector('#harvest-instrument form').requestSubmit()"
# WebGL2 taken away, then the figure made to mount again (the motion switch does that).
NO_WEBGL="HTMLCanvasElement.prototype.getContext = (function (get) { return function (kind) { return kind === 'webgl2' ? null : get.apply(this, arguments); }; })(HTMLCanvasElement.prototype.getContext); document.querySelector('[data-action=motion]').click()"
LOSE="document.querySelector('[data-stage] canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()"

# The page as it opens, at both sizes, with axe and the tab order.
shot --name page --scroll 0,0.12,0.25,0.4,0.55,0.7,0.85,1 --axe --tab 46
shot --name phone --viewports 390x844 --scroll 0.05,0.1,0.15,0.2,0.3,0.5,0.6,0.8,0.9

# Harvest: each of the three plans, then a plan the engine rejects.
shot --name plan0 --scroll 0.13,0.2 --eval "$(plan 0)"
shot --name plan1 --scroll 0.13,0.2 --eval "$(plan 1)"
shot --name plan2 --scroll 0.13,0.2 --eval "$GUESS; $(plan 2)"
shot --name rejected --scroll 0.13,0.19 --eval "$TOO_MUCH"

# All three instruments in use: plan 0, its observations passed on, five answers. axe again on this state.
shot --name used --scroll 0.3,0.36,0.46,0.52,0.6,0.66 --axe --eval "$(plan 0); $USE_RUN; $ANSWERS"

# The figure turned by its slider.
shot --name turned --viewports 1440x900 --scroll 0,0.13 --eval "$(plan 0); $TURN"

# Reduced motion, as the system asks for it.
shot --name still --reduced-motion --scroll 0,0.13,0.5,1 --eval "$(plan 0)"

# The text view, with axe.
shot --name text --scroll 0,0.15,0.3,0.5,0.7,0.85,1 --axe --eval "$(plan 0); $AS_TEXT"

# Without WebGL2, and with a lost context.
shot --name nowebgl --viewports 1440x900 --scroll 0,0.2 --eval "$NO_WEBGL"
shot --name lost --viewports 1440x900 --scroll 0,0.2 --eval "$LOSE"

# Reflow: 320 px wide, and 720 x 450, which is 1440 x 900 at 200% zoom.
shot --name narrow --viewports 320x640 --scroll 0,0.1,0.2,0.4,0.6,0.8,1 --eval "$(plan 0)"
shot --name zoomed --viewports 720x450 --scroll 0,0.2,0.5,0.8 --eval "$(plan 0)"

# The credits page.
shot --name credits --path /credits.html --scroll 0,1 --axe --tab 5

# What the browser fetched on first load. The list is printed through console.error because that is
# the only channel the capture tool reports, so this one runs without --strict.
echo
echo "== first load: every resource the browser fetched, with bytes (the test server does not compress)"
node ../../tools/shot.mjs --serve dist --out shots --wait 2500 --name firstload --viewports 1440x900 \
  --eval "console.error('FETCHED ' + JSON.stringify(performance.getEntriesByType('navigation').concat(performance.getEntriesByType('resource')).map(function (r) { return r.name.replace(location.origin, '') + ' ' + r.transferSize; })))" |
  grep -o "FETCHED.*" | tr ',' '\n'

echo
echo "== addresses written in the built files"
grep -rhoE "https?://[A-Za-z0-9._/-]+" dist | sort | uniq -c

echo
echo "== size of the build"
du -sh dist
ls -l dist/assets

echo
if [ "$failed" -eq 0 ]; then echo "All captures ran with no console error, no page error and no axe violation."; else echo "$failed capture run(s) reported a problem. See above."; fi
exit "$failed"
