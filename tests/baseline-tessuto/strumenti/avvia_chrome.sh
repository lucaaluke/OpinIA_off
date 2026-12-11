#!/bin/sh
# Chrome headless con la GPU del Mac e un microfono finto (un tono periodico), per le catture della baseline.
# uso: sh avvia_chrome.sh <porta> <cartella del profilo, usa e getta>
exec "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
    --remote-debugging-port="$1" --user-data-dir="$2" --no-first-run --no-default-browser-check \
    --enable-gpu-rasterization --ignore-gpu-blocklist \
    --use-fake-ui-for-media-stream --use-fake-device-for-media-stream --autoplay-policy=no-user-gesture-required \
    about:blank
