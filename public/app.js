import { bindUI } from './ui.js';
import { startRecording, stopRecording, lastBlob, isRecording } from './recorder.js';
import { sendStt, sendToServer } from './api.js';
import { sendOsc } from './osc.js';

window.APP_CONFIG = {
  SERVER_URL: 'https://streamscape2.ngrok.app',
  ENDPOINT: '/stt-and-chat'
};

window.startRecording = startRecording;
window.stopRecording = stopRecording;
window.sendStt = sendStt;
window.sendToServer = sendToServer;
window.sendOsc = sendOsc;
window.lastBlob = lastBlob;
window.isRecording = isRecording;

window.SERVER_URL = 'https://streamscape2.ngrok.app'; // .env의 NGROK_DOMAIN_LIDAR 값

// DOM이 완전히 로드된 후에 bindUI 실행
document.addEventListener('DOMContentLoaded', () => {
  bindUI(window.APP_CONFIG);
  // 버튼 바인딩 직접 하지 마세요!
});

export { sendOsc };
