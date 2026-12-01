#!/system/bin/sh
# Runs ON the desk phone (Galaxy A20e, stock Android 11, shell user): once an hour, if
# WeWorkGuest's sign-in has expired, sign in again. Not part of the app.
#
# Start (survives unplugging, but not a reboot):
#   adb -s R58M935QJEN push phone/wifi-login.sh /data/local/tmp/
#   adb -s R58M935QJEN shell 'setsid nohup sh /data/local/tmp/wifi-login.sh >/dev/null 2>&1 &'
# Stop:   adb -s R58M935QJEN shell pkill -f wifi-login.sh
# Log:    adb -s R58M935QJEN shell tail /data/local/tmp/wifi-login.log
# Once:   sh wifi-login.sh once
#
# The taps are for the 1560x720 landscape screen: the "Sign in to a Wi-Fi network"
# notification (first in the shade), then the big green Connect button.

LOG=/data/local/tmp/wifi-login.log
EVERY=3600

log() { echo "$(date '+%F %T') $*" >> "$LOG"; }
needs_login() { dumpsys connectivity | grep -q CAPTIVE_PORTAL; }
landscape() { dumpsys display | grep -q 'mCurrentOrientation=1'; }

login() {
  landscape || { log "not landscape: taps would miss, skipping"; return 1; }
  input keyevent KEYCODE_WAKEUP
  dumpsys notification --noredact | grep -q 'android.title=String (Sign in to a Wi-Fi network)' ||
    { log "no sign-in notification yet"; return 1; }
  cmd statusbar expand-notifications; sleep 3
  input tap 600 415; sleep 5          # the notification
  input tap 760 588; sleep 6          # Connect
  cmd statusbar collapse
}

check() {
  if ! cmd wifi status | grep -q 'connected to "WeWorkGuest"'; then
    log "wifi not on WeWorkGuest: reconnecting"
    svc wifi enable
    cmd wifi connect-network WeWorkGuest open
    sleep 15
  fi
  if ! needs_login; then log "online"; return; fi
  log "sign-in expired: signing in"
  login
  if needs_login; then log "still signed out"; else log "signed in"; fi
}

if [ "$1" = once ]; then check; exit; fi
while :; do
  check
  sleep $EVERY
done
