//# GPT JSON 분석(파싱 포함)

import { OpenAI } from 'openai';
import { CHAT_MODEL } from '../config.js';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const systemPrompt = `You are a helpful assistant that returns ONLY JSON (no prose, no markdown).
Given a Korean user input (transcript), respond in Korean with this exact schema:
{
  "keywords": string[],    // 전송된 문장에서 키워드만 추출(원문에 있는 단어만, 2~8개 권장)
  "scenePrompt": string,   // 실시간 이미지/장면 생성용 프롬프트(카메라/구도/조명/색감 등; 1~2문단)
  "reply": string          // 친근하고 자연스러운 사람형 답변(1문단)
}
Return ONLY valid JSON.`;

export async function gptAnalyze(transcript) {
  const safe = (transcript || '(빈 텍스트)').replace(/"/g, '\\"');

  const userMsg = `transcript: "${safe}"
맥락: "실시간 장면 생성"
목표: "scenePrompt는 1~2문단, reply는 1문단"
제약: "존댓말"`;

  const chat = await openai.chat.completions.create({
    model: CHAT_MODEL,
    temperature: 0.3,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMsg }
    ]
  });

  const raw = chat?.choices?.[0]?.message?.content?.trim?.() || '{}';
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const m = raw.match(/\{[\s\S]*\}$/);
    parsed = m ? JSON.parse(m[0]) : {};
  }

  return {
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
    scenePrompt: typeof parsed.scenePrompt === 'string' ? parsed.scenePrompt : '',
    reply: typeof parsed.reply === 'string' ? parsed.reply : ''
  };
}
