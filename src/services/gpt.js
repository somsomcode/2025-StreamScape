//# GPT JSON 분석(파싱 포함)

import { OpenAI } from 'openai';
import { CHAT_MODEL } from '../config.js';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const systemPrompt = `You are a helpful assistant that returns ONLY JSON (no prose, no markdown).
Given a user input (transcript), respond with this exact schema:
{
  "keywords": string[],    // Extract only keywords from the input sentence (2-8 recommended, in the original language)
  "scenePrompt": string,   // Prompt for real-time image/scene generation (camera, composition, lighting, color, etc.; 1-2 paragraphs, in English)
  "reply": string          // Friendly and natural human-like reply (1 paragraph, in the original language)
}
Return ONLY valid JSON.`;

export async function gptAnalyze(transcript) {
  const safe = (transcript || '(빈 텍스트)').replace(/"/g, '\\"');

  // English prompt for GPT
  const userMsg = `transcript: "${safe}"
맥락: "실시간 장면 생성"
목표: "scenePrompt는 1~2문단, reply는 1문단"
제약: "욕설·비방·성적·정치적 내용 금지"`;

  let attempt = 0;
  let parsed = {};
  let raw = '';

  while (attempt < 3) {
    const chat = await openai.chat.completions.create({
      model: CHAT_MODEL,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMsg }
      ]
    });

    raw = chat?.choices?.[0]?.message?.content?.trim?.() || '{}';
    try {
      parsed = JSON.parse(raw);
    } catch {
      const m = raw.match(/\{[\s\S]*\}$/);
      parsed = m ? JSON.parse(m[0]) : {};
    }

    // 욕설/비방/성적/정치적 내용 필터링 (한국어, 초성 제외, 인물/사이트 추가)
    const allText = [
      ...(Array.isArray(parsed.keywords) ? parsed.keywords : []),
      parsed.scenePrompt || '',
      parsed.reply || ''
    ].join(' ').toLowerCase();

    if (
      /욕|씨발|병신|좆|새끼|개새끼|미친|음란|18|야동|자위|성적|섹스|강간|음란물|비방|죽어|꺼져|정치|대통령|국회의원|정당|선거|민주당|국민의힘|진보|보수|좌파|우파|정치인|정치적|정치권|정치뉴스|정치이슈|정치발언|정치색|이재명|윤석열|일베/.test(allText)
    ) {
      attempt++;
      continue; // 재시도
    }

    // 정상 결과면 반환
    return {
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
      scenePrompt: typeof parsed.scenePrompt === 'string' ? parsed.scenePrompt : '',
      reply: typeof parsed.reply === 'string' ? parsed.reply : ''
    };
  }

  // 3회 시도 후에도 필터링되면 빈 결과 반환
  return {
    keywords: [],
    scenePrompt: '',
    reply: '[GPT] 부적절하거나 정치적인 내용이 감지되어 결과를 반환하지 않습니다.'
  };
}
