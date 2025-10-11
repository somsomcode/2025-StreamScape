#!/usr/bin/env bash
set -euo pipefail

# ========= 설정 =========
CADDYFILE="/opt/homebrew/etc/Caddyfile"
NODE_ENTRY="./src/server.js"
PORT="${PORT:-3000}"                 # .env에 PORT가 있으면 그 값 사용
# ========================

bold() { printf "\033[1m%s\033[0m\n" "$*"; }
info() { printf "🔹 %s\n" "$*"; }
ok()   { printf "✅ %s\n" "$*"; }
warn() { printf "⚠️  %s\n" "$*"; }
err()  { printf "❌ %s\n" "$*" >&2; }

# 1) 현재 IP 자동 감지 (Wi-Fi 기본: en0)
detect_ip() {
  local ip
  if ip=$(ipconfig getifaddr en0 2>/dev/null); then
    echo "$ip"
  else
    # 유선 등 다른 인터페이스 탐색 (macOS)
    ip=$(ipconfig getifaddr en1 2>/dev/null || true)
    if [[ -n "${ip}" ]]; then
      echo "$ip"
    else
      # 리눅스 호환 (있으면 사용)
      ip=$(hostname -I 2>/dev/null | awk '{print $1}')
      echo "$ip"
    fi
  fi
}

IP="$(detect_ip)"
if [[ -z "${IP}" ]]; then
  err "로컬 IP를 찾지 못했습니다. Wi-Fi가 켜져 있는지 확인하세요."
  exit 1
fi

export SERVER_IP="${IP}"
bold "🟢 감지된 IP: ${SERVER_IP}"

# 2) 필수 바이너리 확인
command -v caddy >/dev/null || { err "caddy가 설치되어 있지 않습니다. (brew install caddy)"; exit 1; }
command -v node  >/dev/null || { err "node가 설치되어 있지 않습니다."; exit 1; }

# 3) 포트 점유 확인 (선택)
if lsof -iTCP -sTCP:LISTEN -P | grep -q ":${PORT} "; then
  warn "PORT ${PORT}를 사용하는 프로세스가 있습니다. Node 서버가 이미 실행 중일 수 있어요."
fi

# 4) Caddy 실행 (환경변수 전달 위해 sudo -E 사용)
info "Caddy를 재시작합니다… (도메인: ${SERVER_IP}.nip.io)"
# 백그라운드로 띄우기
# 이미 brew services로 실행 중이라면 중복될 수 있으니 먼저 중지 시도(무시 가능)
if brew services list 2>/dev/null | grep -q "^caddy"; then
  info "brew services로 실행 중인 caddy가 있으면 중지 시도"
  brew services stop caddy >/dev/null 2>&1 || true
fi

# 이전 caddy 프로세스가 있다면 종료 시도
pkill -f "caddy run --config" >/dev/null 2>&1 || true
sleep 0.3

# env(SERVER_IP) 보존(-E)하여 Caddyfile 템플릿 변수 치환
sudo -E caddy run --config "${CADDYFILE}" >/tmp/caddy.out 2>/tmp/caddy.err &
CADDY_PID=$!
sleep 1

if ! ps -p ${CADDY_PID} >/dev/null 2>&1; then
  err "Caddy 실행 실패! /tmp/caddy.err 로그를 확인하세요."
  exit 1
fi
ok "Caddy 실행 (pid: ${CADDY_PID})"

# 5) Node 서버 실행
info "Node 서버 실행: ${NODE_ENTRY}"
node "${NODE_ENTRY}" &
NODE_PID=$!
sleep 1
if ! ps -p ${NODE_PID} >/dev/null 2>&1; then
  err "Node 서버 실행 실패!"
  # Caddy도 종료
  kill ${CADDY_PID} >/dev/null 2>&1 || true
  exit 1
fi
ok "Node 서버 실행 (pid: ${NODE_PID})"

bold "=============================================="
ok   "HTTPS : https://${SERVER_IP}.nip.io/index.html?pairId=room-01"
ok   "WSS   : wss://${SERVER_IP}.nip.io/ws?clientType=pc&pairId=room-01"
bold "=============================================="
info "종료하려면 Ctrl + C"

# 6) Ctrl+C 시 두 프로세스 정리
cleanup() {
  echo
  info "정리 중…"
  kill ${NODE_PID} >/dev/null 2>&1 || true
  kill ${CADDY_PID} >/dev/null 2>&1 || true
  ok "종료 완료"
}
trap cleanup INT

# 포그라운드 유지
wait
