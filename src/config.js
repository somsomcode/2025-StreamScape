export const PORT = process.env.PORT || 3000; // Vite(5173) 충돌 방지
export const STATIC_DIR = 'public';
export const STT_MODEL_PRIMARY = process.env.STT_MODEL || 'gpt-4o-transcribe';
export const CHAT_MODEL = process.env.CHAT_MODEL || 'gpt-4o-mini';
