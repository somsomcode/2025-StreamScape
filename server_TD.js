// server.js
// npm i ws
import { WebSocketServer } from "ws";

const wss = new WebSocketServer({ port: 8465 });
console.log("✅ WebSocket 서버 실행 중: ws://localhost:8465");

wss.on("connection", (ws, req) => {
  console.log("📡 TouchDesigner 연결됨:", req.socket.remoteAddress);

  // 주기적으로 메시지 보내기 (예: 1초마다)
  const interval = setInterval(() => {
    const msg = "반복 메시지: " + new Date().toLocaleTimeString();
    ws.send(msg);

    // 🔎 디버그 로그
    console.log("➡ 서버 → TD 전송:", msg);
  }, 1000);

  ws.on("message", (msg) => {
    console.log("⬅ TD → 서버:", msg.toString());
  });

  ws.on("close", () => {
    console.log("❌ 연결 종료");
    clearInterval(interval); // 연결 끊기면 반복 멈추기
  });

  ws.on("error", (err) => {
    console.error("🛑 WebSocket Error:", err.message || err);
  });
});
