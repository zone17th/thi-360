FROM node:22.23.3-bookworm-slim@sha256:c3de60bf2f9dd0ac6370e6117950ff62d6e339527e7472301c9c78a017978392
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    orca speech-dispatcher speech-dispatcher-espeak-ng pulseaudio dbus-x11 at-spi2-core \
    xvfb xauth openbox chromium chromium-driver python3-selenium xdotool socat \
    && rm -rf /var/lib/apt/lists/*
USER node
WORKDIR /home/node

COPY boot.sh case.py /runner/
ENTRYPOINT ["dbus-run-session","--","bash","/runner/boot.sh"]
