import { startRecording, stopRecording, lastBlob } from './recorder.js';
import { sendStt, sendToServer } from './api.js';
import { sendOsc } from './osc.js';

export function bindUI(config) {
  const $ = id => document.getElementById(id);
  const btnRecord = $('btnRecord');
  const btnStop = $('btnStop');
  const btnSend = $('btnSend');
  const userText = $('userText');
  const kwText = $('kwText');
  const sceneText = $('sceneText');
  const gptText = $('gptText');
  const btnOsc = $('btnOsc');
  const btnOscGpt = $('btnOscGpt');
  const oscPortInput = $('oscPort'); // OSC 포트 입력창
  const oscPortGptInput = $('oscPort2'); // GPT 프롬프트 OSC 포트 입력창

  if (btnRecord) btnRecord.onclick = () => {
    console.log('녹음 시작 클릭');
    startRecording({
      onStart: () => {
        btnRecord.disabled = true;
        btnStop.disabled = false;
        btnRecord.textContent = '정지';
        // 녹음 중 애니메이션 등 추가
      },
      onStop: async (blob) => {
        console.log('녹음 onStop 콜백, blob:', blob);
        btnRecord.disabled = false;
        btnStop.disabled = true;
        btnRecord.textContent = '시작';
        if (blob) {
          btnSend.disabled = false; // 이 코드가 있어야 버튼이 활성화됨
          // STT 처리
          const sttResult = await sendStt(config.SERVER_URL, blob);
          userText.textContent = sttResult.transcript || '(빈 텍스트)';
          window.dispatchEvent(new CustomEvent('transcript', { detail: sttResult.transcript }));
        }
      },
      onError: (e) => { alert('녹음 오류: ' + e.message); }
    });
  };

  if (btnStop) btnStop.onclick = () => {
    console.log('녹음 정지 클릭');
    stopRecording();
    // 필요시 UI 상태 변경 등 추가
  };

  if (btnSend) btnSend.onclick = async () => {
    try {
      console.log('사용자 발화 전송 버튼 클릭, lastBlob:', lastBlob);
      if (!lastBlob) {
        console.warn('lastBlob 없음, 서버 전송 불가');
        return;
      }
      btnSend.disabled = true;
      const result = await sendToServer(config.SERVER_URL, config.ENDPOINT, lastBlob);
      console.log('서버 응답:', result);
      // 페이지별로 필요한 결과만 표시
      if (userText) userText.textContent  = result.transcript || '(빈 텍스트)';
      if (kwText) kwText.textContent    = Array.isArray(result.keywords) && result.keywords.length ? '• ' + result.keywords.join('\n• ') : '(없음)';
      // 필요 없는 내용은 업데이트하지 않음

      // 디버그: send-finish 이벤트 발생 로그
      console.log('send-finish 이벤트 발생', result);
      window.dispatchEvent(new CustomEvent('send-finish', { detail: result }));

    } catch (e) {
      console.error('서버 전송 오류:', e);
    } finally {
      btnSend.disabled = false;
    }
  }

  if (btnOsc) btnOsc.onclick = async () => {
    const address = '/test';
    const args = ['테스트'];
    const port = oscPortInput && oscPortInput.value ? Number(oscPortInput.value) : 9000;
    console.log('OSC 테스트 전송 버튼 클릭:', { address, args, port });
    try {
      const result = await sendOsc(config.SERVER_URL, address, args, port);
      console.log('OSC 서버 응답:', result);
    } catch (e) {
      console.error('OSC 메시지 전송 실패:', e);
    }
  };

  if (btnOscGpt) btnOscGpt.onclick = async () => {
    const address = '/gpt/prompt';
    const args = [sceneText.textContent]; // 장면 프롬프트 내용 전송
    const port = oscPortGptInput && oscPortGptInput.value ? Number(oscPortGptInput.value) : 9000;
    console.log('GPT 프롬프트 OSC 전송 버튼 클릭:', { address, args, port });
    try {
      const result = await sendOsc(config.SERVER_URL, address, args, port);
      console.log('OSC 서버 응답:', result);
    } catch (e) {
      console.error('GPT 프롬프트 OSC 메시지 전송 실패:', e);
    }
  };
}