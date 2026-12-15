set -eu
mkdir sketch
cat > sketch/sketch.ino
case "${1:-uno}" in
  nano) target=arduino:avr:nano:cpu=atmega328 ;;
  uno) target=arduino:avr:uno ;;
  *) exit 2 ;;
esac
timeout -k 1 25 arduino-cli compile --jobs 1 --fqbn "$target" --libraries /opt/libraries --build-path /tmp/build sketch >&2
cat build/sketch.ino.hex
