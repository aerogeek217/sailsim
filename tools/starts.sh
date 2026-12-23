#!/bin/bash
# the start of a race on the standard course from many wind directions, four at a time: tools/starts.sh [knots] [seconds after the horn] [directions...]
kt=${1:-9}; t=${2:-15}; shift 2; for d in ${@:-0 45 90 135 180 225 270 315}; do echo "$d"; done | xargs -P 4 -I{} sh -c "LIM=$t timeout 55 node tools/test_race.mjs {} $kt .35 9 4 1 club 1 -std" | grep -A1 standard | sed 's/standard course.*/standard course/;s/, buoy hits.*early/, early/;s/, capsizes.*//'
