(() => {
  const { SERVER_URL, ENDPOINT } = window.APP_CONFIG;

  let mediaRecorder = null;
  let chunks = [];
  let isRecording = false;
  let lastBlob = null; // 정지 후 전송용

  // DOM
  const $ = (id) => document.getElementById(id);
  const btnRecord = $('btnRecord');
  const btnSend   = $('btnSend');
  const recAni    = $('recAni');
  const statusEl  = $('status');
  const userText  = $('userText');
  const kwText    = $('kwText');
  const sceneText = $('sceneText');
  const gptText   = $('gptText');
  const resultList = $('resultList');

  function setStatus(msg) {
    statusEl.textContent = msg;
    console.log('[status]', msg);
  }

  function setRecAnimation(on) {
    recAni.classList.toggle('visible', on);
    recAni.classList.toggle('hidden', !on);
  }

  async function getSupportedMimeType() {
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

  async function startRecording() {
    if (isRecording) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('이 브라우저는 마이크 권한을 지원하지 않습니다.');
      return;
    }
    try {
      chunks = [];
      lastBlob = null;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = await getSupportedMimeType();
      mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstart = () => {
        isRecording = true;
        btnRecord.textContent = '⏹️ 정지';
        btnSend.disabled = true;
        setRecAnimation(true);
        setStatus(`녹음 중… 말하세요. (${mediaRecorder.mimeType || 'default codec'})`);

        // 이전 결과 초기화
        userText.textContent  = '—';
        kwText.textContent    = '—';
        sceneText.textContent = '—';
        gptText.textContent   = '—';
      };

      mediaRecorder.onerror = (e) => {
        console.error('MediaRecorder error:', e);
        setStatus('녹음 중 오류가 발생했습니다.');
      };

      mediaRecorder.onstop = () => {
        isRecording = false;
        btnRecord.textContent = '🎙️ 녹음 시작';
        setRecAnimation(false);

        if (!chunks.length) {
          setStatus('녹음 데이터가 비어 있습니다. 다시 시도해주세요.');
          btnSend.disabled = true;
          return;
        }
        lastBlob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        chunks = [];
        setStatus('정지됨. 전송 버튼을 눌러 서버로 보낼 수 있습니다.');
        btnSend.disabled = false;

        try { mediaRecorder.stream.getTracks().forEach(t => t.stop()); } catch {}
        mediaRecorder = null;
      };

      mediaRecorder.start();
    } catch (err) {
      console.error(err);
      setStatus(err.name === 'NotAllowedError'
        ? '마이크 권한이 거부되었습니다. 브라우저 설정에서 허용해주세요.'
        : '마이크 시작 실패: ' + err.message);
    }
  }

  function stopRecording() {
    if (!mediaRecorder || !isRecording) return;
    try {
      mediaRecorder.stop();
      setStatus('정지 중…');
    } catch (e) {
      console.error(e);
      setStatus('정지에 실패했습니다: ' + e.message);
    }
  }

  async function sendToServer() {
    if (!lastBlob) {
      setStatus('전송할 오디오가 없습니다. 먼저 녹음 후 정지하세요.');
      return;
    }
    try {
      btnSend.disabled = true;
      setStatus('서버로 전송 중… (STT → GPT)');

      const form = new FormData();
      form.append('audio', lastBlob, 'speech.webm');

      const res = await fetch(`${SERVER_URL}${ENDPOINT}`, {
        method: 'POST',
        body: form
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`서버 오류: ${res.status} ${text}`);
      }

      const saved = await res.json();
      // saved: { id, ts, transcript, keywords[], scenePrompt, reply }

      userText.textContent = saved.transcript || '(빈 텍스트)';

      const kws = Array.isArray(saved.keywords) ? saved.keywords : [];
      kwText.textContent    = kws.length ? '• ' + kws.join('\n• ') : '(없음)';
      sceneText.textContent = saved.scenePrompt || '(없음)';
      gptText.textContent   = saved.reply || '(응답 없음)';

      // 즉시 리스트에도 반영(WS가 오기 전에)
      prependResultItem(saved);

      setStatus('완료 ✅');
    } catch (err) {
      console.error(err);
      setStatus('실패 ❌ ' + err.message);
    } finally {
      btnSend.disabled = !lastBlob; // 재전송 허용
    }
  }

  // 누적 리스트 DOM 추가
  function prependResultItem(row) {
    const li = document.createElement('li');
    li.className = 'result-item';
    const dt = new Date(row.ts || Date.now());
    const time = dt.toLocaleString();

    li.innerHTML = `
      <div class="result-meta">#${row.id?.slice(-6) || '------'} · ${time}</div>
      <div><b>STT:</b> ${escapeHtml(row.transcript || '')}</div>
      <div class="result-kw"><b>키워드:</b> ${(row.keywords || []).join(', ') || '(없음)'}</div>
      <div class="result-scene"><b>장면 프롬프트</b><br>${escapeHtml(row.scenePrompt || '')}</div>
      <div class="result-reply"><b>사람형 대답</b><br>${escapeHtml(row.reply || '')}</div>
    `;
    resultList.prepend(li);
  }

  function escapeHtml(s) {
    return (s || '').replace(/[&<>"']/g, (c) =>
      ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])
    );
  }

  // 이벤트
  btnRecord.addEventListener('click', () => {
    if (!isRecording) startRecording();
    else stopRecording();
  });
  btnSend.addEventListener('click', sendToServer);

  // 단축키
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      btnRecord.click();
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!btnSend.disabled) btnSend.click();
    }
  });

  // 초기 상태 애니메이션 숨김
  setRecAnimation(false);

  // 전역에서 리스트 갱신에 쓸 수 있게 내보내기(WS 모듈이 호출)
  window.prependResultItem = prependResultItem;
})();
