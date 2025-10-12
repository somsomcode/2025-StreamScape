(() => {
  const { SERVER_URL, ENDPOINT } = window.APP_CONFIG; // 서버 설정 불러오기

  // ===== 전역 바인딩 가드(핫리로드/중복 스크립트 대비) =====
  window.__BIND_OSC_TEST__   ??= false;
  window.__BIND_OSC_GPT__    ??= false;
  window.__BIND_OSC_CUSTOM__ ??= false;
  window.__BIND_KEYS__       ??= false;

  // ===== 공통 상태 =====
  let mediaRecorder = null;
  let chunks = [];
  let isRecording = false;
  let lastBlob = null; // 녹음된 오디오 저장용

  // ===== DOM =====
  const $ = (id) => document.getElementById(id);
  const btnRecord  = $('btnRecord');
  const btnSend    = $('btnSend');
  const recAni     = $('recAni');
  const statusEl   = $('status');
  const userText   = $('userText');
  const kwText     = $('kwText');
  const sceneText  = $('sceneText');
  const gptText    = $('gptText');
  const resultList = $('resultList');

  // [OSC] 버튼들
  const btnOsc      = $('btnOsc');      // 테스트(9000)
  const btnOscGpt   = $('btnOscGpt');   // GPT 프롬프트(9001)
  const btnOscSend1 = $('btnOscSend');  // 사용자 입력 전송(옵션)
  const btnOscSend2 = $('btnOscSend2'); // 사용자 입력 전송(옵션)
  const btnOscSend3 = $('btnOscSend3'); // 사용자 입력 전송(옵션)
  const btnOscCustom= $('btnOscCustom');// 사용자 입력 전송(옵션)

  // ===== 유틸 =====
  function setStatus(msg) {
    if (statusEl) {
      statusEl.textContent = msg;
    }
    console.log('[status]', msg);
  }
  function setRecAnimation(on) {
    if (!recAni) return;
    recAni.classList.toggle('visible', on);
    recAni.classList.toggle('hidden', !on);
  }
  function escapeHtml(s) {
    return (s || '').replace(/[&<>"']/g, (c) =>
      ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])
    );
  }
  function isMobile() {
    return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  }

  // ===== 미디어/녹음 =====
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
        if (btnRecord) btnRecord.textContent = '⏹️ 정지';
        if (btnSend) btnSend.disabled = true;
        setRecAnimation(true);
        setStatus(`녹음 중… (${mediaRecorder.mimeType || 'default codec'})`);
        if (userText)  userText.textContent  = '—';
        if (kwText)    kwText.textContent    = '—';
        if (sceneText) sceneText.textContent = '—';
        if (gptText)   gptText.textContent   = '—';
      };

      mediaRecorder.onerror = (e) => {
        console.error('MediaRecorder error:', e);
        setStatus('녹음 중 오류가 발생했습니다.');
      };

      mediaRecorder.onstop = () => {
        isRecording = false;
        if (btnRecord) btnRecord.textContent = '🎙️ 녹음 시작';
        setRecAnimation(false);

        if (!chunks.length) {
          setStatus('녹음 데이터가 없습니다.');
          if (btnSend) btnSend.disabled = true;
          return;
        }
        lastBlob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        chunks = [];
        setStatus('정지됨. 전송 버튼으로 서버에 보낼 수 있습니다.');
        if (btnSend) btnSend.disabled = false;

        try { mediaRecorder.stream.getTracks().forEach(t => t.stop()); } catch {}
        mediaRecorder = null;
      };

      mediaRecorder.start();
    } catch (err) {
      console.error(err);
      setStatus(err.name === 'NotAllowedError'
        ? '마이크 권한이 거부되었습니다.'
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
      setStatus('정지 실패: ' + e.message);
    }
  }

  async function sendToServer() {
    if (!lastBlob) {
      setStatus('전송할 오디오가 없습니다.');
      return;
    }
    try {
      if (btnSend) btnSend.disabled = true;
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
      if (userText)  userText.textContent  = saved.transcript || '(빈 텍스트)';
      if (kwText)    kwText.textContent    = (saved.keywords || []).length
        ? '• ' + saved.keywords.join('\n• ')
        : '(없음)';
      if (sceneText) sceneText.textContent = saved.scenePrompt || '(없음)';
      if (gptText)   gptText.textContent   = saved.reply || '(응답 없음)';

      prependResultItem(saved);
      setStatus('완료 ✅');
    } catch (err) {
      console.error(err);
      setStatus('실패 ❌ ' + err.message);
    } finally {
      if (btnSend) btnSend.disabled = !lastBlob;
    }
  }

  function prependResultItem(row) {
    if (!resultList) return;
    const li = document.createElement('li');
    li.className = 'result-item';
    const dt = new Date(row.ts || Date.now());
    const time = dt.toLocaleString();

    li.innerHTML = `
      <div class="result-meta">#${row.id?.slice(-6) || '------'} · ${time}</div>
      <div><b>STT:</b> ${escapeHtml(row.transcript || '')}</div>
      <div><b>키워드:</b> ${(row.keywords || []).join(', ') || '(없음)'}</div>
      <div><b>장면 프롬프트:</b><br>${escapeHtml(row.scenePrompt || '')}</div>
      <div><b>GPT 응답:</b><br>${escapeHtml(row.reply || '')}</div>
    `;
    resultList.prepend(li);
  }

  // ===== OSC 전송 공통 =====
  async function sendOsc(address, args = [], port = 9000) {
    const res = await fetch(`${SERVER_URL}/osc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, args, port })
    });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      throw new Error(`OSC send failed: ${res.status} ${t}`);
    }
    return res.json();
  }
  // 포트 별 래퍼
  const sendOsc9000 = (address, args = []) => sendOsc(address, args, 9000); // 기본/테스트
  const sendOsc9001 = (address, args = []) => sendOsc(address, args, 9001); // GPT/텍스트

  // 화면 값 추출
  function getSceneAndKeywords() {
    const scene = (sceneText?.textContent || '').trim();
    const kws   = (kwText?.textContent || '').replace(/^•\s*/gm, '').trim();
    return [scene, kws];
  }

  // ===== 이벤트 바인딩 =====

  // 녹음 버튼
  btnRecord && (btnRecord.onclick = () => {
    console.log('[UI] 🎙️ Record button clicked');
    if (!isRecording) startRecording();
    else stopRecording();
  });

  // 서버 전송 버튼
  btnSend && (btnSend.onclick = async () => {
    setStatus('서버로 전송 중… (STT → GPT)');
    try {
      await sendToServer();
      setStatus('GPT 분석 및 결과 표시 완료 ✅');
    } catch (e) {
      setStatus('GPT 분석 실패 ❌ ' + e.message);
    }
  });

  // ---- [9000] 테스트 버튼: "/text" "text osc" 1회만 전송 ----
  if (btnOsc && !window.__BIND_OSC_TEST__) {
    window.__BIND_OSC_TEST__ = true;
    btnOsc.onclick = async () => {
      setStatus('OSC 테스트 전송 중… (9000)');
      try {
        await sendOsc9000('/text', ['text osc']); // << 오직 1메시지
        setStatus('OSC 테스트 전송 완료 ✅ (9000, 1회)');
        console.log('✅ [OSC 9000] "/text" : "text osc"');
      } catch (e) {
        setStatus('OSC 테스트 전송 실패 ❌ ' + e.message);
        console.warn('❌ [OSC 9000] 전송 실패:', e);
      }
    };
  }

  // ---- [9001] GPT 프롬프트 버튼: "/text" [scene, kws] ----
  if (btnOscGpt && !window.__BIND_OSC_GPT__) {
    window.__BIND_OSC_GPT__ = true;
    btnOscGpt.onclick = async () => {
      setStatus('GPT 프롬프트 OSC 전송 중… (9001)');
      try {
        const [scene, kws] = getSceneAndKeywords();
        await sendOsc9001('/text', [scene, kws]);
        setStatus('GPT 프롬프트 OSC 전송 완료 ✅ (9001)');
        console.log('✅ [OSC 9001] "/text" :', { scene, kws });
      } catch (e) {
        setStatus('GPT 프롬프트 OSC 전송 실패 ❌ ' + e.message);
        console.warn('❌ [OSC 9001] 전송 실패:', e);
      }
    };
  }

  // ---- 사용자 입력 전송(여러 버튼을 같은 로직으로) ----
  function bindCustomOsc(btnEl, addressId, argsId, portId) {
    btnEl.onclick = async () => {
      const address = document.getElementById(addressId)?.value.trim();
      const argsRaw = document.getElementById(argsId)?.value.trim();
      const portInput = portId ? document.getElementById(portId)?.value.trim() : '';
      const port = portInput ? Number(portInput) : 9000;

      const args = argsRaw ? argsRaw.split(',').map(s => s.trim()) : [];
      setStatus(`사용자 OSC 전송 중… (포트 ${port})`);
      try {
        await sendOsc(address, args, port);
        setStatus(`사용자 OSC 전송 완료 ✅ (${address}, 포트 ${port})`);
        console.log(`✅ [OSC ${port}] 사용자 입력 전송:`, { address, args });
      } catch (e) {
        setStatus('사용자 OSC 전송 실패 ❌ ' + e.message);
        console.warn(`❌ [OSC ${port}] 사용자 입력 실패:`, e);
      }
    };
  }

  // 모든 입력창에 포트ID 포함해서 바인딩
  bindCustomOsc(
    document.getElementById('btnOscSend'),
    'oscAddress',
    'oscArgs',
    'oscPort'
  );
  bindCustomOsc(
    document.getElementById('btnOscSend2'),
    'oscAddress2',
    'oscArgs2',
    'oscPort2'
  );
  bindCustomOsc(
    document.getElementById('btnOscSend3'),
    'oscAddress3',
    'oscArgs3',
    'oscPort3'
  );

  // ---- 단축키 ----
  if (!window.__BIND_KEYS__) {
    window.__BIND_KEYS__ = true;
    window.onkeydown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        btnRecord?.click();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (!btnSend?.disabled) btnSend.click();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        btnOsc?.click();
      }
    };
  }

  // 초기 상태
  setRecAnimation(false);

  // 전역 노출: 다른 모듈(예: WebSocket)에서 호출 가능
  window.prependResultItem = prependResultItem;
})();
