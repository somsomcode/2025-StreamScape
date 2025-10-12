export const HOST = process.env.HOST || '0.0.0.0';
export const PORT = process.env.PORT || 3000;
export const STATIC_DIR = 'public';
export const STT_MODEL_PRIMARY = process.env.STT_MODEL || 'gpt-4o-transcribe';
export const CHAT_MODEL = process.env.CHAT_MODEL || 'gpt-4o-mini';

// OSC 환경 변수 추가 (선택)
export const OSC_HOST = process.env.OSC_HOST || '127.0.0.1';
export const OSC_PORT = Number(process.env.OSC_PORT || 9000);
