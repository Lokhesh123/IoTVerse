FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y curl ca-certificates xz-utils libslirp0 libglib2.0-0 libpixman-1-0 libgcrypt20 libgnutls30 libnuma1 libfdt1 libzstd1 && rm -rf /var/lib/apt/lists/*
RUN set -e; for arch in xtensa riscv32; do curl -fLsS --retry 3 "https://github.com/espressif/qemu/releases/download/esp-develop-9.2.2-20260417/qemu-$arch-softmmu-esp_develop_9.2.2_20260417-x86_64-linux-gnu.tar.xz" -o "$arch.tar.xz"; done; echo '0eecb2a34a5586c0e59110f77b9343b7b336e82fdb0e1a30e1dc1bab8a547e35  xtensa.tar.xz' | sha256sum -c -; echo '547f03e04701a92cbb699f7f7d015adc1f5b5ef93cbb94c0dd9b7107e2d84e77  riscv32.tar.xz' | sha256sum -c -; for arch in xtensa riscv32; do tar xf "$arch.tar.xz" --strip-components=1 -C /usr/local; done
RUN apt-get update && apt-get install -y --no-install-recommends libsdl2-2.0-0 libepoxy0 libusb-1.0-0 libpulse0 libjpeg62-turbo libpng16-16 libvte-2.91-0 && rm -rf /var/lib/apt/lists/*
RUN ldd /usr/local/bin/qemu-system-xtensa; qemu-system-xtensa -M help && qemu-system-riscv32 -M help

COPY preview.sh /preview.sh
USER 65534:65534
WORKDIR /tmp
ENTRYPOINT ["sh","/preview.sh"]
