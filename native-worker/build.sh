set -eu
mkdir sketch out
cat > sketch/sketch.ino
timeout -k 2 240 arduino-cli compile --jobs 2 --fqbn "$1" --build-path /tmp/build --output-dir /tmp/out sketch >&2
cd out
zip -q - *.bin *.hex *.uf2 > /tmp/firmware.zip
base64 -w0 /tmp/firmware.zip
