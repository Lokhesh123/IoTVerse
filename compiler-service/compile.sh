set -eu
mkdir sketch
cat > sketch/sketch.ino
timeout -k 1 25 arduino-cli compile --jobs 1 --fqbn arduino:avr:uno --build-path /tmp/build sketch >&2
cat build/sketch.ino.hex
