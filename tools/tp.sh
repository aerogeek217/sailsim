#!/bin/bash
cd "$(dirname "$0")/.."; d=$(mktemp -d); for m in static polar sail tack; do timeout 110 node tools/test_physics.mjs $m >$d/$m 2>&1 & done; wait; cat $d/static $d/polar $d/sail $d/tack
