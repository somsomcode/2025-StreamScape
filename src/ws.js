import { WebSocketServer } from 'ws';

// 🔧 ping/heartbeat on/off 제어
const ENABLE_PING = process.env.WS_ENABLE_PING !== '1'; // 기본값: 켜짐 (환경변수 WS_ENABLE_PING=0 으로 끌 수 있음)
const PING_INTERVAL_MS = Number(process.env.PING_INTERVAL_MS || 10000);
const VERBOSE = process.env.WS_VERBOSE === '1';

export function setupWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  function log(...args) {
    if (VERBOSE) console.log('[WS]', ...args);
  }

  // 🔹 새 연결 시도 로그
  wss.on('connection', (ws, req) => {
    const addr = req.socket?.remoteAddress;
    const port = req.socket?.remotePort;
    log(`connection attempt from ${addr}:${port}`);

    ws.isAlive = true;
    log(`client connected OK (${addr}:${port}), active=${wss.clients.size}`);

    ws.on('pong', () => {
      ws.isAlive = true;
      log('pong ← alive');
    });

    ws.on('message', (buf) => {
      const msg = buf.toString();
      log(`message(${msg.length}B): ${msg.slice(0,80)}`);
      if (msg === 'ping') return ws.send('pong');
      if (msg.startsWith('echo:')) return ws.send(msg);
    });

    ws.on('close', (code, reason) => {
      log(`client closed (code=${code}, reason=${reason?.toString?.() || ''}), active=${wss.clients.size}`);
    });

    ws.on('error', (err) => {
      console.warn('[WS] client error:', err?.message || err);
    });
  });

  // 🔹 Ping/heartbeat 루프 (옵션)
  let interval = null;
  if (ENABLE_PING) {
    interval = setInterval(() => {
      wss.clients.forEach((ws) => {
        if (ws.isAlive === false) {
          log('terminate dead client');
          return ws.terminate();
        }
        ws.isAlive = false;
        try {
          ws.ping();                 // 프로토콜 ping
          ws.send('--');             // TD에서 확인 가능한 문자열
          log('ping → client + heartbeat');
        } catch (e) {
          console.warn('[WS] ping error:', e?.message || e);
        }
      });
    }, PING_INTERVAL_MS);
  }

  wss.on('close', () => interval && clearInterval(interval));

  const broadcast = (msg) => {
    const payload = typeof msg === 'string' ? msg : JSON.stringify(msg);
    wss.clients.forEach(c => c.readyState === 1 && c.send(payload));
    log(`broadcasted to ${wss.clients.size} clients`);
  };

  const getStats = () => ({
    activeClients: wss.clients.size,
    pingIntervalMs: ENABLE_PING ? PING_INTERVAL_MS : 0,
    pingEnabled: ENABLE_PING
  });

  return { broadcast, getStats };
}
