#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NODE_BIN="${NODE_BIN:-$(command -v node || echo /opt/homebrew/bin/node)}"
SCRIPT="$DIR/agy-theme-cdp.mjs"
PID_FILE="$DIR/agy-theme-cdp.pid"
LOG_FILE="$DIR/agy-theme-cdp.log"
LAUNCH_LABEL="${AGY_LAUNCH_LABEL:-com.antigravity.ui-theme-cdp}"
PLIST_FILE="$HOME/Library/LaunchAgents/${LAUNCH_LABEL}.plist"
LAUNCH_DOMAIN="gui/$(id -u)"

is_launchd_loaded() {
  launchctl print "${LAUNCH_DOMAIN}/${LAUNCH_LABEL}" >/dev/null 2>&1
}

launchd_pid() {
  launchctl print "${LAUNCH_DOMAIN}/${LAUNCH_LABEL}" 2>/dev/null | awk '/^\tpid = / {print $3; exit}'
}

legacy_pid() {
  if [[ -f "$PID_FILE" ]]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
      echo "$pid"
      return 0
    fi
  fi
  return 1
}

is_running() {
  local lpid
  lpid="$(launchd_pid || true)"
  if [[ "$lpid" =~ ^[0-9]+$ ]] && kill -0 "$lpid" 2>/dev/null; then
    return 0
  fi
  if legacy_pid >/dev/null; then
    return 0
  fi
  return 1
}

wait_for_launchd_pid() {
  local pid=""
  for _ in {1..10}; do
    pid="$(launchd_pid || true)"
    if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
      echo "$pid"
      return 0
    fi
    sleep 0.4
  done
  return 1
}

stop_legacy_pid() {
  local pid
  pid="$(legacy_pid || true)"
  if [[ -n "$pid" ]]; then
    kill "$pid" 2>/dev/null || true
    for _ in {1..10}; do
      if ! kill -0 "$pid" 2>/dev/null; then
        break
      fi
      sleep 0.2
    done
    rm -f "$PID_FILE"
    echo "$pid"
    return 0
  fi
  return 1
}

cmd_start() {
  if [[ -f "$PLIST_FILE" ]]; then
    local lpid
    lpid="$(launchd_pid || true)"
    if [[ "$lpid" =~ ^[0-9]+$ ]] && kill -0 "$lpid" 2>/dev/null; then
      echo "agy-theme-cdp daemon is already running via launchd (pid $lpid)"
      return 0
    fi

    stop_legacy_pid >/dev/null || true

    if is_launchd_loaded; then
      launchctl kickstart -k "${LAUNCH_DOMAIN}/${LAUNCH_LABEL}"
    else
      launchctl enable "${LAUNCH_DOMAIN}/${LAUNCH_LABEL}" 2>/dev/null || true
      if ! launchctl bootstrap "${LAUNCH_DOMAIN}" "$PLIST_FILE" 2>/dev/null; then
        sleep 1
        launchctl bootstrap "${LAUNCH_DOMAIN}" "$PLIST_FILE"
      fi
    fi

    if lpid="$(wait_for_launchd_pid)"; then
      echo "Started agy-theme-cdp via launchd (pid $lpid)"
      return 0
    else
      echo "Failed to start agy-theme-cdp via launchd. Check $LOG_FILE"
      exit 1
    fi
  fi

  if is_running; then
    echo "agy-theme-cdp daemon is already running (pid $(cat "$PID_FILE"))"
    return 0
  fi
  local pid
  pid="$(python3 - "$NODE_BIN" "$SCRIPT" "$LOG_FILE" <<'PY'
import subprocess, sys
node_bin, script, log_file = sys.argv[1:4]
with open(log_file, 'ab') as log:
    p = subprocess.Popen(
        [node_bin, script, 'daemon'],
        stdin=subprocess.DEVNULL,
        stdout=log,
        stderr=log,
        start_new_session=True,
        close_fds=True,
    )
print(p.pid)
PY
)"
  echo "$pid" >"$PID_FILE"
  sleep 2
  if kill -0 "$pid" 2>/dev/null; then
    echo "Started agy-theme-cdp daemon (pid $pid)"
  else
    echo "Failed to start agy-theme-cdp daemon. Check $LOG_FILE"
    rm -f "$PID_FILE"
    exit 1
  fi
}

cmd_stop() {
  local stopped=0
  if is_launchd_loaded; then
    local lpid
    lpid="$(launchd_pid || true)"
    launchctl bootout "${LAUNCH_DOMAIN}/${LAUNCH_LABEL}" 2>/dev/null || true
    for _ in {1..15}; do
      if ! is_launchd_loaded && { [[ -z "$lpid" ]] || ! kill -0 "$lpid" 2>/dev/null; }; then
        break
      fi
      sleep 0.2
    done
    stopped=1
    echo "Stopped agy-theme-cdp launchd service${lpid:+ (pid $lpid)}"
  fi

  local legacy
  if legacy="$(stop_legacy_pid)"; then
    stopped=1
    echo "Stopped agy-theme-cdp daemon (pid $legacy)"
  fi

  rm -f "$PID_FILE"
  if [[ "$stopped" -eq 0 ]]; then
    echo "agy-theme-cdp daemon is not running"
  fi
  return 0
}

cmd_restart() {
  if [[ -f "$PLIST_FILE" ]] && is_launchd_loaded; then
    stop_legacy_pid >/dev/null || true
    launchctl kickstart -k "${LAUNCH_DOMAIN}/${LAUNCH_LABEL}"
    local lpid
    if lpid="$(wait_for_launchd_pid)"; then
      echo "Restarted agy-theme-cdp via launchd (pid $lpid)"
      return 0
    else
      echo "Failed to restart agy-theme-cdp via launchd. Check $LOG_FILE"
      exit 1
    fi
  fi
  cmd_stop
  cmd_start
}

cmd_status() {
  local lpid legacy
  lpid="$(launchd_pid || true)"
  legacy="$(legacy_pid || true)"
  if [[ "$lpid" =~ ^[0-9]+$ ]] && kill -0 "$lpid" 2>/dev/null; then
    echo "Daemon: RUNNING (pid $lpid, launchd)"
  elif [[ -n "$legacy" ]]; then
    echo "Daemon: RUNNING (pid $legacy)"
  else
    echo "Daemon: STOPPED"
  fi
  if [[ -f "$PLIST_FILE" ]]; then
    echo "AutoStart: ENABLED ($PLIST_FILE)"
  else
    echo "AutoStart: DISABLED"
  fi
  "$NODE_BIN" "$SCRIPT" inspect
}

cmd_build() {
  "$NODE_BIN" "$DIR/build-fused-bundle.mjs"
}

cmd_update_assets() {
  if [[ -d "$DIR/vendor/antigravity-studio-kit/.git" ]]; then
    git -C "$DIR/vendor/antigravity-studio-kit" pull --ff-only
  else
    mkdir -p "$DIR/vendor"
    git clone --depth 1 https://github.com/cool-boy2024/antigravity-studio-kit.git "$DIR/vendor/antigravity-studio-kit"
  fi
  cmd_build
  echo "Updated fused assets from antigravity-studio-kit."
  if is_running; then
    cmd_stop
    cmd_start
  else
    "$NODE_BIN" "$SCRIPT" once
  fi
}

cmd_install_launchd() {
  mkdir -p "$HOME/Library/LaunchAgents"
  cat >"$PLIST_FILE" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LAUNCH_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${NODE_BIN}</string>
    <string>${SCRIPT}</string>
    <string>daemon</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${DIR}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>ThrottleInterval</key>
  <integer>5</integer>
  <key>StandardOutPath</key>
  <string>${LOG_FILE}</string>
  <key>StandardErrorPath</key>
  <string>${LOG_FILE}</string>
</dict>
</plist>
EOF
  echo "Installed LaunchAgent: $PLIST_FILE"
  cmd_stop >/dev/null 2>&1 || true
  cmd_start
}

cmd_uninstall_launchd() {
  cmd_stop
  if [[ -f "$PLIST_FILE" ]]; then
    rm -f "$PLIST_FILE"
    echo "Removed LaunchAgent: $PLIST_FILE"
  else
    echo "LaunchAgent not found: $PLIST_FILE"
  fi
}

case "${1:-status}" in
  start) cmd_start ;;
  stop) cmd_stop ;;
  restart) cmd_restart ;;
  status) cmd_status ;;
  once) "$NODE_BIN" "$SCRIPT" once ;;
  build) cmd_build ;;
  reload) "$NODE_BIN" "$SCRIPT" reload ;;
  restore) cmd_stop; "$NODE_BIN" "$SCRIPT" restore ;;
  set-theme) shift; "$NODE_BIN" "$SCRIPT" set-theme "${1:-google}" "${2:-}" ;;
  update-assets) cmd_update_assets ;;
  install-launchd) cmd_install_launchd ;;
  uninstall-launchd) cmd_uninstall_launchd ;;
  *)
    echo "Usage: $0 {start|stop|restart|status|once|build|reload|restore|set-theme <id>|update-assets|install-launchd|uninstall-launchd}"
    exit 2
    ;;
esac
