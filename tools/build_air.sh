#!/bin/sh
# Compile the airflow solver to WebAssembly. Only needed after changing src/air/air.c; needs clang with the wasm32 target and lld.
cd "$(dirname "$0")/.." && clang --target=wasm32 -O3 -ffast-math -msimd128 -nostdlib -Wall -Wno-unused-function -Wno-unused-variable -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=65536 -o src/air/air.wasm src/air/air.c && ls -l src/air/air.wasm
