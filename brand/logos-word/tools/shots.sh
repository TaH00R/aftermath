#!/bin/sh
# Capture the gallery with the shared screenshot tool. Run from the repository root on the build machine:
#   sh brand/logos-word/tools/shots.sh              every view
#   sh brand/logos-word/tools/shots.sh sheet zg1    only the named element ids
set -e
D=brand/logos-word
S=$D/shots
# --strict: a console error or a page error stops the run
shot() { node tools/shot.mjs --strict --serve $D --out $S --viewports 1600x1000 --wait 300 "$@"; }
ids() { grep -o "id=\"$1[0-9]*\"" $D/index.html | cut -d'"' -f2; }
big() { ffmpeg -loglevel error -y "$@"; }
all=
if [ $# -eq 0 ]; then
  all=1
  shot --full --name gallery
  set -- sheet small favicons plain $(ids f) $(ids zg) $(ids w)
fi
for id in "$@"; do shot --selector "#$id" --name "$id"; done
# The favicon cuts again, four times larger with hard pixels, to judge them at their true size.
if [ -f $S/favicons-1600-s000.png ]; then big -i $S/favicons-1600-s000.png -vf scale=iw*4:ih*4:flags=neighbor $S/favicons-x4.png; fi
# The sheet of 120 and 72 px sizes again, three times larger with hard pixels, one file per column.
if [ -f $S/small-1600-s000.png ]; then for i in 0 1 2; do big -i $S/small-1600-s000.png -vf "crop=iw/3:ih:$i*iw/3:0,scale=iw*3:ih*3:flags=neighbor" $S/small-x3-$i.png; done; fi
# The small sizes of the three finished sets (112, 88 and 64 px), three times larger with hard pixels.
if [ -n "$all" ]; then
  for f in $(ids f); do shot --selector "#$f .frow + .frow figure.light" --name "$f-small"; done
  big -i $S/f01-small-1600-s000.png -i $S/f02-small-1600-s000.png -i $S/f03-small-1600-s000.png -filter_complex "vstack=inputs=3,scale=iw*3:ih*3:flags=neighbor" $S/finalists-small-x3.png
fi
echo done
