(() => {
  const { SERVER_URL, WS_PATH } = window.APP_CONFIG;

  const url = new URL(SERVER_URL);
  const wsProto = url.protocol === 'https:' ? 'wss' : 'ws';
  const wsUrl = `${wsProto}://${url.host}${WS_PATH}`;

  const ws = new WebSocket(wsUrl);

  ws.onopen = () => console.log('[WS] connected', wsUrl);
  ws.onclose = () => console.log('[WS] closed');
  ws.onerror = (e) => console.warn('[WS] error', e);

 ws.onmessage = (evt) => {
  // evt.data 가 바로 scenePrompt 문자열
  const el = document.getElementById('sceneText');
  if (el && typeof evt.data === 'string') {
    el.textContent = evt.data || '(없음)';
  }
};

})();