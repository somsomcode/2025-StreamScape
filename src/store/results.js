//# 인메모리 결과 리스트

import { randomUUID } from 'node:crypto';

const results = []; 
// row: { id, ts, transcript, keywords[], scenePrompt, reply }

export function addResult({ transcript = '', keywords = [], scenePrompt = '', reply = '' }) {
  const row = {
    id: randomUUID(),
    ts: Date.now(),
    transcript,
    keywords: Array.isArray(keywords) ? keywords : [],
    scenePrompt,
    reply
  };
  results.push(row);
  return row;
}

export function getResults() {
  // 최신이 위로 오게 정렬해서 반환하려면 아래 주석 해제
  // return [...results].sort((a, b) => b.ts - a.ts);
  return results;
}
