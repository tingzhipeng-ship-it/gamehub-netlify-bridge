// GameHub V3 — server-side online AI. Node.js Netlify Function.
// API secrets and access code MUST be set as Netlify environment variables.
const respond = (obj, status=200) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});
const SYSTEM = {
  chat: 'You are GameHub Mini V2 assistant. Provide accurate, concise help about ESP32-WROOM-32, MicroPython SSD1306, games, website setup, GPIO and safe debugging. Never claim that a hardware feature was verified unless the user supplied results. Ask for pin assignments instead of guessing.',
  debug: 'You are a careful ESP32-WROOM-32 and MicroPython debugging assistant. Diagnose provided errors clearly. Use SSD1306 128x64, SoftI2C SDA 21 SCL 22 address 0x3C. Do not invent test results or GPIO assignments. Return practical, readable steps.',
  design: 'You are a GameHub Mini V2 dashboard design assistant. Suggest accessible, responsive layouts and concrete UI changes. Do not claim changes were made to the real live site.',
  game: `Generate ONE original small MicroPython game module for ESP32-WROOM-32 with 128x64 SSD1306 framebuffer via GameHub's supplied runtime. Return ONLY Python code, no Markdown fences. The runtime supplies oled (framebuf-like object with fill, text, pixel, rect, show), buttons (dictionary of bool controls), and time. Provide a class Game with __init__, update(self,buttons), draw(self,oled), and reset(self). Avoid imports except time and random, avoid Wi-Fi, filesystem writes, subprocesses, eval, networking, battery ADC, pins, sleeping in update, external libraries or copyrighted material. Draw using integer coords in 128x64, keep memory lightweight. This is generated source to be reviewed, not run automatically.`,
};

export const config = {rateLimit:{action:'rate_limit',aggregateBy:'ip',windowSize:60,windowLimit:12}};

export default async (request) => {
  if (request.method === 'GET') return respond({service:'gamehub-ai', available: Boolean(process.env.OPENROUTER_API_KEY && process.env.GAMEHUB_AI_MODEL && process.env.GAMEHUB_AI_ACCESS_CODE), mode:'server-only-key'});
  if (request.method !== 'POST') return respond({error:'Method not allowed'},405);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return respond({error:'Origin not allowed'},403);
  const key = process.env.OPENROUTER_API_KEY;
  const model = process.env.GAMEHUB_AI_MODEL;
  const access = process.env.GAMEHUB_AI_ACCESS_CODE;
  if (!key || !model || !access) return respond({error:'AI backend not configured. Add server environment variables first.'},503);
  const provided = request.headers.get('x-gamehub-code') || '';
  if (provided.length > 512) return respond({error:'Incorrect AI access code'},401);
  // timingSafeEqual prevents quick prefix guesses; access code is never sent to clients.
  const { timingSafeEqual } = await import('node:crypto');
  const a = new TextEncoder().encode(provided); const b = new TextEncoder().encode(access);
  if (a.length !== b.length || !timingSafeEqual(Buffer.from(a), Buffer.from(b))) return respond({error:'Incorrect AI access code'},401);
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) return respond({error:'Expected JSON'},415);
  const len = Number(request.headers.get('content-length') || 0);
  if (len > 13000) return respond({error:'Request too large'},413);
  let body;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 13000) return respond({error:'Request too large'},413);
    body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error('Invalid payload');
  } catch { return respond({error:'Invalid JSON'},400); }
  const mode = String(body.mode || 'chat');
  if (!Object.prototype.hasOwnProperty.call(SYSTEM,mode)) return respond({error:'Invalid AI mode'},400);
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 6000) return respond({error:'Prompt must be 1–6000 characters'},400);
  const history = Array.isArray(body.history) ? body.history.slice(-6).map(x=>({role:x.role==='assistant'?'assistant':'user', content:String(x.content||'').slice(0,1200)})) : [];
  try {
    const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions',{
      method:'POST',signal:AbortSignal.timeout(25000),
      headers:{'Authorization':`Bearer ${key}`,'Content-Type':'application/json','X-Title':'GameHub Mini V2'},
      body:JSON.stringify({model,messages:[{role:'system',content:SYSTEM[mode]},...history,{role:'user',content:prompt}],temperature:mode==='game'?0.3:0.5,max_tokens:mode==='game'?2100:950})
    });
    if(!upstream.ok) return respond({error:`AI provider returned HTTP ${upstream.status}. Check model, account limits and balance.`},502);
    const data = await upstream.json();
    const content = data?.choices?.[0]?.message?.content;
    const output = typeof content==='string' ? content.slice(0,19000) : '';
    if(!output) return respond({error:'The model returned no text'},502);
    return respond({reply:output,mode,model,usage:data.usage||null});
  } catch (err) { return respond({error:err?.name==='TimeoutError'?'AI request timed out':'AI provider unavailable'},502); }
};
