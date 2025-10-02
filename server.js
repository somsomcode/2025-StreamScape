// server.js  (ESM)
// package.json: { "type": "module" }
import 'dotenv/config.js';
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import os from 'os';
import multer from 'multer';
import { OpenAI } from 'openai';

// ---- 기본 설정
const PORT = process.env.PORT || 3000; // ⚠️ Vite(5173)와 충돌 피하려면 3000 권장
const STT_MODEL_PRIMARY = process.env.STT_MODEL || 'gpt-4o-transcribe';
const CHAT_MODEL = process.env.CHAT_MODEL || 'gpt-4o-mini';

const app = express();
app.use(cors({ origin: true, methods: ['POST','OPTIONS'], allowedHeaders: ['Content-Type','Authorization'] }));
app.options('/stt-and-chat', cors());
app.use(express.static('public'));

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ---- 업로드 저장소: 확장자 보장
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(os.tmpdir())),
  filename: (_req, file, cb) => {
    let ext = path.extname(file?.originalname || '').toLowerCase();
    const mime = (file?.mimetype || '').toLowerCase();
    if (!ext) {
      if (mime.includes('webm')) ext = '.webm';
      else if (mime.includes('ogg')) ext = '.ogg';
      else if (mime.includes('wav')) ext = '.wav';
      else if (mime.includes('mpeg') || mime.includes('mp3')) ext = '.mp3';
      else if (mime.includes('mp4') || mime.includes('m4a')) ext = '.m4a';
      else ext = '.webm';
    }
    cb(null, `speech_${Date.now()}${ext}`);
  }
});
const upload = multer({ storage });

// ---- 메서드 가드 + 프리플라이트
app.all('/stt-and-chat', (req, res, next) => {
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  next();
});

// ---- STT + GPT 엔드포인트
app.post('/stt-and-chat', upload.single('audio'), async (req, res) => {
  const filePath = req.file?.path;
  if (!filePath) return res.status(400).json({ error: 'audio file missing' });

  const transcribe = async (model) => {
    const stream = fs.createReadStream(filePath);
    return openai.audio.transcriptions.create({
      model,
      file: stream,
      language: 'ko', // 🇰🇷 한국어 인식 고정 (필요 없으면 주석 처리)
    });
  };

  try {
    // 1) 4o-transcribe 시도 → 실패 시 whisper-1 폴백
    let tr;
    try {
      tr = await transcribe(STT_MODEL_PRIMARY);
    } catch (e) {
      console.warn('⚠️ primary STT failed, fallback to whisper-1:', e?.code || e?.message);
      tr = await transcribe('whisper-1');
    }
    const transcript = (tr?.text || tr?.data?.text || '').trim();

    // 2) GPT에게 JSON만 반환하도록 요청
    const systemPrompt = `You are a helpful assistant that returns ONLY JSON (no prose, no markdown).
Given a Korean user input (transcript), respond in Korean with this exact schema:
{
  "keywords": string[],    // 전송된 문장에서 키워드만 추츌, 문장에 있는 단어만 쓰세요
  "scenePrompt": string,   // 실시간 이미지 생성용 장면 프롬프트(카메라/구도/조명/색감 등 포함 가능; 1~2문단)
  "reply": string          // 친근하고 자연스러운 사람형 답변(1문단)
}
Return ONLY valid JSON.`;

    const userMsg = `transcript: "${transcript || '(빈 텍스트)'}"
맥락: "실시간 장면 생성"
목표: "scenePrompt는 1~2문단, reply는 1문단"
제약: "존댓말"`;

    const chat = await openai.chat.completions.create({
      model: CHAT_MODEL,
      temperature: 0.3,
      response_format: { type: 'json_object' }, // ✅ JSON 보장
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMsg }
      ]
    });

    const raw = chat?.choices?.[0]?.message?.content?.trim?.() || '{}';

    // 3) 안전 파싱
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const m = raw.match(/\{[\s\S]*\}$/);
      parsed = m ? JSON.parse(m[0]) : {};
    }

    const keywords = Array.isArray(parsed.keywords) ? parsed.keywords : [];
    const scenePrompt = typeof parsed.scenePrompt === 'string' ? parsed.scenePrompt : '';
    const reply = typeof parsed.reply === 'string' ? parsed.reply : '';

    res.json({ transcript, keywords, scenePrompt, reply });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e) });
  } finally {
    try { fs.unlinkSync(filePath); } catch {}
  }
});

// ---- 시작
app.listen(PORT, () => {
  console.log(`✅ Server running: http://localhost:${PORT}`);
});
