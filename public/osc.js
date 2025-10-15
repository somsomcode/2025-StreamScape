export async function sendOsc(serverUrl, address, args = [], port = 9000) {
  const res = await fetch(`${serverUrl}/osc`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address, args, port })
  });
  if (!res.ok) throw new Error('OSC send failed');
  return await res.json();
}