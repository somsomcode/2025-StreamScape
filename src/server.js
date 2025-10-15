// HTTP + Express + WS 부트스트랩

import fs from 'fs';
import 'dotenv/config.js';
import http from 'http';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { transcribeWithFallback } from './services/stt.js';

import { PORT, STATIC_DIR /*, HOST*/ } from './config.js';
import { setupWebSocket } from './ws.js';
import sttAndChatRouter from './routes/sttAndChat.js';
import { getResults } from './store/results.js';

// ✅ OSC
import osc from 'osc';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

const app = express();

// ───────────────────────────────────────
//  공통 미들웨어
// ───────────────────────────────────────
app.use(cors({
  origin: '*', // 모든 도메인 허용 (보안상 필요한 도메인만 허용하는 것이 더 안전)
  methods: ['GET','POST','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));

// 정적 파일 (예: public/)
app.use(express.static(path.resolve(__dirname, '..', STATIC_DIR)));

// ───────────────────────────────────────
//  ✅ 헬스 체크 (라우터보다 먼저!)
// ───────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ ok: true, status: 'healthy', time: new Date().toISOString() });
});

// 누적 결과 조회(테스트용)
app.get('/results', (_req, res) => res.json(getResults()));

// ───────────────────────────────────────
//  업스트림 라우터 (필요 시 내부에서 404 catch-all 두지 마세요)
// ───────────────────────────────────────
app.use('/', sttAndChatRouter);

// STT만 처리하는 엔드포인트 추가 (예: /stt-only)
app.post('/stt-only', async (req, res) => {
  try {
    // 오디오 파일 받기 (멀티파트/form-data)
    if (!req.headers['content-type']?.includes('multipart/form-data')) {
      return res.status(400).json({ ok: false, error: 'multipart/form-data로 전송해야 합니다.' });
    }
    // multer 등으로 파일 파싱 필요 (간단 예시)
    const multer = (await import('multer')).default;
    const upload = multer().single('audio');
    upload(req, res, async function(err) {
      if (err || !req.file) {
        return res.status(400).json({ ok: false, error: '오디오 파일을 받지 못했습니다.' });
      }
      // 파일을 임시 경로에 저장
      const tmpPath = `/tmp/stt_${Date.now()}.webm`;
      await fs.promises.writeFile(tmpPath, req.file.buffer);
      // OpenAI STT 처리
      const sttResult = await transcribeWithFallback(tmpPath);
      // 임시 파일 삭제
      fs.promises.unlink(tmpPath).catch(() => {});
      return res.json({ ok: true, transcript: sttResult.text });
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// ───────────────────────────────────────
//  ✅ OSC 설정/엔드포인트
// ───────────────────────────────────────
// ✅ OSC 포트 분리: 기본(9000), GPT 프롬프트용(9001)
const OSC_HOST = 'https://streamscape2.ngrok.app';
const OSC_PORT = Number(process.env.OSC_PORT || 9000);
const OSC_GPT_PORT = Number(process.env.OSC_GPT_PORT || 9001);

// OSC 포트 관리 객체
const oscPorts = {};

// OSC 포트 생성 함수
function getOscPort(port) {
  if (!oscPorts[port]) {
    oscPorts[port] = new osc.UDPPort({
      localAddress: '0.0.0.0',
      localPort: 0,
      remoteAddress: OSC_HOST,
      remotePort: port,
    });
    oscPorts[port].on('ready', () => {
      console.log(`✅ OSC   : udp://${OSC_HOST}:${port}`);
    });
    oscPorts[port].on('error', (e) => console.error(`OSC(${port}) error:`, e?.message || e));
    oscPorts[port].open();
  }
  return oscPorts[port];
}

// 공용 전송 함수 (사용자 지정 포트)
function sendOSC(address, args = [], port = OSC_PORT) {
  if (typeof address !== 'string' || !address.startsWith('/')) {
    throw new Error('OSC address must be a string starting with "/"');
  }
  console.log(`[OSC] Send: address=${address}, args=${JSON.stringify(args)}, port=${port}`);
  const oscPort = getOscPort(port);
  oscPort.send({ address, args: Array.isArray(args) ? args : [args] });
}

// 서버 어디서나 쓰게 등록(필요시 라우터에서 app.get('oscSend')로 사용)
app.set('oscSend', sendOSC);

// HTTP → OSC (포트 선택)
app.post('/osc', (req, res) => {
  try {
    const { address = '/app/trigger', args = [], port = OSC_PORT } = req.body || {};
    sendOSC(address, args, port);
    return res.json({ ok: true, address, args, to: `${OSC_HOST}:${port}` });
  } catch (e) {
    return res.status(400).json({ ok: false, error: e.message });
  }
});

// 간단 핑(문자·숫자 섞어보기)
app.get('/debug/osc-ping', (_req, res) => {
  try {
    sendOSC('/ping', ['hello', Date.now(), 1]);
    res.json({ ok: true, to: `${OSC_HOST}:${OSC_PORT}` });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ───────────────────────────────────────
//  HTTP + WS
// ───────────────────────────────────────
const server = http.createServer(app);

// ⚠️ setupWebSocket(server) 내부에서 반드시 { path: '/ws' } 로 설정되어 있어야 합니다.
const { broadcast /*, getStats*/ } = setupWebSocket(server);

// 라우트에서 접근 가능하게 등록
app.set('wsBroadcast', broadcast);

// (선택) WS 상태 조회 라우트
app.get('/debug/ws-info', (_req, res) => {
  try {
    // getStats()가 ws.js에 없으면 최소 정보만 응답
    // return res.json({ ok: true, ...getStats() });
    return res.json({ ok: true, note: 'attach getStats() from ws.js if needed' });
  } catch {
    return res.json({ ok: true, note: 'no getStats available' });
  }
});

// 실행 로그
console.log(`ℹ️  WS_VERBOSE=${process.env.WS_VERBOSE || 0} PING_INTERVAL_MS=${process.env.PING_INTERVAL_MS || 15000}`);

// ───────────────────────────────────────
//  ✅ 리슨: 반드시 0.0.0.0 (외부 접근용)
// ───────────────────────────────────────
server.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ HTTP  : http://0.0.0.0:${PORT}`);
  console.log(`✅ WS    : ws://0.0.0.0:${PORT}/ws`);

  // OSC 디버그 메시지 전송 (서버 시작 시)
  setTimeout(() => {
    try {
      sendOSC('/debug/server-start', ['서버 시작됨', Date.now()]);
      sendOSC('/debug/server-start', ['서버 시작됨(GPT)', Date.now()], OSC_GPT_PORT);
      console.log('[OSC] 디버그 메시지 전송됨: /debug/server-start');
    } catch (e) {
      console.error('[OSC] 디버그 메시지 전송 실패:', e.message);
    }
  }, 500);
});
