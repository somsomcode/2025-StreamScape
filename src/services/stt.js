// src/services/stt.js
import fs from 'fs';
import { OpenAI } from 'openai';

const STT_MODEL_PRIMARY = process.env.STT_MODEL || 'gpt-4o-transcribe';
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function transcribeWithFallback(filePath) {
  const run = async (model) => {
    const stream = fs.createReadStream(filePath);
    return openai.audio.transcriptions.create({
      model,
      file: stream,
      language: 'ko'
    });
  };

  try {
    return await run(STT_MODEL_PRIMARY);
  } catch (e) {
    console.warn('⚠️ STT primary failed, fallback to whisper-1:', e?.code || e?.message);
    return run('whisper-1');
  }
}
