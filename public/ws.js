(() => {
  // ngrok에서 발급받은 WSS 주소 사용
  const wsUrl = 'wss://unadored-nonfloatingly-houston.ngrok-free.dev/ws';

  // WebSocket 연결 생성
  const ws = new WebSocket(wsUrl);

  // --- 이벤트 리스너 등록 ---

  ws.onopen = () => console.log('[WS] connected', wsUrl);
  ws.onclose = () => console.log('[WS] closed');
  ws.onerror = (e) => console.warn('[WS] error', e);
  ws.onmessage = (evt) => {
    // evt.data 에는 서버에서 보낸 문자열(scenePrompt)이 들어있음
    console.log('[WS] message:', evt.data);
  };
})();
