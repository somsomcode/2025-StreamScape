// src/routes/sttAndChat.js
// # /stt-and-chat 라우트(+multer 업로드)

import express from 'express';
import multer from 'multer';
import os from 'os';
import path from 'path';
import fs from 'fs';

import { transcribeWithFallback } from '../services/stt.js';
import { gptAnalyze } from '../services/gpt.js';
import { addResult } from '../store/results.js';

const router = express.Router();

// 업로드 저장소: 확장자 보장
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

// 메서드 가드 + 프리플라이트
router.all('/stt-and-chat', (req, res, next) => {
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  next();
});

// STT + GPT + 저장 + WS(문자열) 브로드캐스트
router.post('/stt-and-chat', upload.single('audio'), async (req, res) => {
  const filePath = req.file?.path;
  if (!filePath) return res.status(400).json({ error: 'audio file missing' });

  let saved = null; // 응답/브로드캐스트에 사용할 레퍼런스

  try {
    // 1) STT
    const tr = await transcribeWithFallback(filePath);
    const transcript = (tr?.text || tr?.data?.text || '').trim();

    // 2) GPT
    const { keywords, scenePrompt, reply } = await gptAnalyze(transcript);

    // 3) 저장 (인메모리)
    saved = addResult({ transcript, keywords, scenePrompt, reply });

    // 4) HTTP 응답(전체 결과)
    res.json(saved);

    // 5) WS 브로드캐스트: 장면 프롬프트만 "문자열"로 전송
    const broadcast = req.app.get('wsBroadcast');
    if (broadcast && typeof saved.scenePrompt === 'string') {
      // 문자열만 전송 (JSON 아님)
      broadcast(saved.scenePrompt);
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: String(e?.message || e) });
  } finally {
    // 업로드 파일 정리
    try { fs.unlinkSync(filePath); } catch {}
  }
});

export default router;
