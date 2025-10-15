import { lastBlob } from './recorder.js';

export async function sendStt(serverUrl, blob) {
  const form = new FormData();
  form.append('audio', blob, 'speech.webm');
  const res = await fetch(`${serverUrl}/stt-only`, { method: 'POST', body: form });
  if (!res.ok) throw new Error('STT 서버 오류');
  return await res.json();
}

export async function sendToServer(serverUrl, endpoint, blob) {
  const form = new FormData();
  form.append('audio', blob, 'speech.webm');
  const res = await fetch(`${serverUrl}${endpoint}`, { method: 'POST', body: form });
  if (!res.ok) throw new Error('서버 오류');
  return await res.json();
}