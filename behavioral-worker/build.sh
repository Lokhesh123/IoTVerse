set -eu
ulimit -f 16384
cat > sketch.cpp
timeout 15 clang++ --target=wasm32 -std=c++17 -Os -ffreestanding -fsanitize-coverage=trace-pc -nostdlib -fno-exceptions -fno-rtti -I/lab -include Arduino.h -Wl,--no-entry,--export=startSketch,--initial-memory=262144,--max-memory=262144 -o sketch.wasm sketch.cpp
timeout 8 wasm-opt sketch.wasm --asyncify --pass-arg=asyncify-imports@env.sleep_us -o sim.wasm
base64 -w0 sim.wasm
