#!/bin/bash
# parts of a race on the standard course from many wind directions, four at a time: LEG=1 LIM=900 KT=9 tools/legs.sh 0 90 180 ...   (SK=easy|club|fast)
for d in "$@"; do echo "$d"; done | xargs -P 4 -I{} sh -c "timeout 100 node tools/test_race.mjs {} ${KT:-9} .35 9 ${N:-3} 1 ${SK:-club} ${SEED:-2} -std $X" | grep -A1 'course' | sed 's/standard course [0-9]*m//;s/   starts [^|]*|/  /;s/ | [0-9]*s to run.*//;s/, capsizes 0//;s/, early 0//'
