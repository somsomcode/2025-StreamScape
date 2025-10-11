//HTTP + Express + WS 부트스트랩

import 'dotenv/config.js';
import http from 'http';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

import { PORT, STATIC_DIR } from './config.js';
import { setupWebSocket } from './ws.js';
import sttAndChatRouter from './routes/sttAndChat.js';
import { getResults } from './store/results.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

const app = express();

// CORS & 바디 파서 & 정적
app.use(cors({ origin: true, methods: ['GET','POST','OPTIONS'], allowedHeaders: ['Content-Type','Authorization'] }));
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '..', STATIC_DIR)));

// 라우트
app.use('/', sttAndChatRouter);

// 누적 결과 조회(테스트용)
app.get('/results', (_req, res) => res.json(getResults()));

// HTTP + WS
const server = http.createServer(app);
const { broadcast } = setupWebSocket(server);

// 라우트에서 접근 가능하게 등록
app.set('wsBroadcast', broadcast);
app.get('/debug/ws-info', (_req, res) => {
  res.json({ ok: true, ...getStats() });
});

// (선택) 실행 로그에 현재 설정 출력
console.log(`ℹ️  WS_VERBOSE=${process.env.WS_VERBOSE || 0} PING_INTERVAL_MS=${process.env.PING_INTERVAL_MS || 15000}`);

server.listen(PORT, () => {
  console.log(`✅ HTTP  : http://localhost:${PORT}`);
  console.log(`✅ WS    : ws://localhost:${PORT}/ws`);
});
