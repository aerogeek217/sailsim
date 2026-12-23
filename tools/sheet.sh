#!/bin/bash
# sheet.sh jobs.json out.png cols shot1 shot2 ... : render and tile the shots into one picture
here="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$here/../shots"; cd "$here/../shots"; j=$1; o=$2; c=$3; shift 3; rm -f "$@"; timeout 110 node "$here/app.mjs" "$PWD/$j"; python3 - $o $c "$@" <<'P'
import sys,os; from PIL import Image
o,c,f=sys.argv[1],int(sys.argv[2]),[x for x in sys.argv[3:] if os.path.exists(x)]
if f:
    I=[Image.open(x).convert('RGB') for x in f]; w,h=I[0].size; s=Image.new('RGB',(w*c,h*((len(I)+c-1)//c)))
    for i,m in enumerate(I): s.paste(m.resize((w,h)),((i%c)*w,(i//c)*h))
    s.save(o)
P
