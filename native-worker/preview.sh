set -eu
case "$1" in
 esp32|esp32s3) cpu=xtensa ;;
 esp32c3) cpu=riscv32 ;;
 *) exit 2 ;;
esac
cat > flash.bin
size=$(stat -c%s flash.bin)
for n in 4194304 8388608 16777216; do
 if [ "$size" -le "$n" ]; then truncate -s "$n" flash.bin; break; fi
done
status=0
timeout -k 2 15 qemu-system-$cpu -M "$1" -nographic -monitor none -serial file:uart.log -nic none -icount 3 -drive file=flash.bin,if=mtd,format=raw || status=$?
head -c 65536 uart.log
[ "$status" = 124 ] || exit "$status"
