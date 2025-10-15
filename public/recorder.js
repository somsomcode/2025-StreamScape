export let lastBlob = null;
export let isRecording = false;
let mediaRecorder = null;
let chunks = [];

export async function getSupportedMimeType() {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg'
  ];
  for (const t of candidates) {
    if (window.MediaRecorder?.isTypeSupported?.(t)) return t;
  }
  return '';
}

export function startRecording({ onStart, onStop, onError }) {
  console.log('startRecording 호출됨');
  if (isRecording) {
    console.log('이미 녹음 중입니다.');
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    onError && onError(new Error('이 브라우저는 마이크 권한을 지원하지 않습니다.'));
    return;
  }
  chunks = [];
  lastBlob = null;
  navigator.mediaDevices.getUserMedia({ audio: true }).then(async stream => {
    console.log('getUserMedia 성공, stream:', stream);
    const mimeType = await getSupportedMimeType();
    mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

    mediaRecorder.ondataavailable = e => {
      console.log('ondataavailable 발생, size:', e.data.size);
      if (e.data.size > 0) chunks.push(e.data);
      console.log('chunks 길이:', chunks.length);
    };
    mediaRecorder.onstart = () => {
      console.log('MediaRecorder onstart');
      isRecording = true;
      onStart && onStart(mediaRecorder);
    };
    mediaRecorder.onerror = (e) => {
      console.error('MediaRecorder 오류:', e);
      onError && onError(e);
    };
    mediaRecorder.onstop = () => {
      console.log('MediaRecorder onstop');
      isRecording = false;
      if (!chunks.length) {
        lastBlob = null;
        console.log('녹음 데이터가 비어 있습니다.');
      } else {
        lastBlob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        console.log('lastBlob:', lastBlob);
      }
      chunks = [];
      onStop && onStop(lastBlob);
      try { mediaRecorder.stream.getTracks().forEach(t => t.stop()); } catch (err) { console.error('트랙 정지 오류:', err); }
      mediaRecorder = null;
    };
    mediaRecorder.start();
    console.log('mediaRecorder.start() 호출됨');
  }).catch(err => {
    console.error('getUserMedia 실패:', err);
    onError && onError(err);
  });
}

export function stopRecording() {
  console.log('stopRecording 호출됨');
  if (mediaRecorder && isRecording) {
    console.log('mediaRecorder.stop() 호출');
    mediaRecorder.stop();
  } else {
    console.log('mediaRecorder 없음 또는 녹음 중 아님');
  }
}