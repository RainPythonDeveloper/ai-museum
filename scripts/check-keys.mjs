// Checks every external API the app uses and prints what is available.
// Run: npm run check-keys   (reads .env via node --env-file)
// Never prints key values.

const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => console.log(`  ✘ ${m}`);
const info = (m) => console.log(`    ${m}`);

async function getJson(url, headers) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}

async function checkOpenAI() {
  console.log("\nOpenAI");
  const key = process.env.OPENAI_API_KEY;
  if (!key) return bad("OPENAI_API_KEY is empty (required)");
  const { status, body } = await getJson("https://api.openai.com/v1/models", { Authorization: `Bearer ${key}` });
  if (status !== 200) return bad(`HTTP ${status}: ${JSON.stringify(body).slice(0, 200)}`);
  const ids = body.data.map((m) => m.id).sort();
  ok(`key works, ${ids.length} models`);
  const pick = (re) => ids.filter((id) => re.test(id));
  info(`chat: ${pick(/^(gpt-|o\d)/).filter((i) => !/audio|realtime|transcribe|tts|image|search/.test(i)).slice(-25).join(", ")}`);
  info(`speech-to-text: ${pick(/transcribe|whisper/).join(", ")}`);
  info(`images: ${pick(/image|dall-e/).join(", ")}`);
  const want = process.env.OPENAI_MODEL;
  if (want) (ids.includes(want) ? ok : bad)(`OPENAI_MODEL=${want} ${ids.includes(want) ? "available" : "NOT available"}`);
}

async function checkEleven() {
  console.log("\nElevenLabs");
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return bad("ELEVENLABS_API_KEY is empty (optional: browser voice fallback)");
  const h = { "xi-api-key": key };
  // Keys can be restricted to TTS only: /user and /models then answer 401, which is fine.
  const sub = await getJson("https://api.elevenlabs.io/v1/user/subscription", h);
  if (sub.status === 200) ok(`credits used ${sub.body.character_count} / ${sub.body.character_limit}`);
  else info(`credits: not readable with this key (HTTP ${sub.status}, restricted key)`);
  const voices = await getJson("https://api.elevenlabs.io/v1/voices", h);
  if (voices.status !== 200) return bad(`voices HTTP ${voices.status}: key does not work`);
  ok(`key works, ${voices.body.voices.length} voices`);
  info(voices.body.voices.map((v) => `${v.name.split(" - ")[0]} ${v.voice_id}`).join(", "));
  // 1-word Kazakh synthesis (~10 credits) proves the model + language actually work.
  const voice = process.env.ELEVENLABS_VOICE_ID || voices.body.voices[0].voice_id;
  const model = process.env.ELEVENLABS_MODEL || "eleven_v3";
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { ...h, "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Сәлеметсіз бе", model_id: model, language_code: "kk" }),
    signal: AbortSignal.timeout(30000),
  });
  if (res.ok) ok(`Kazakh TTS works (${model}, voice ${voice}, ${(await res.arrayBuffer()).byteLength} bytes)`);
  else bad(`Kazakh TTS failed: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
}

async function checkNvidia() {
  console.log("\nNVIDIA build");
  const key = process.env.NVIDIA_API_KEY;
  if (!key) return bad("NVIDIA_API_KEY is empty (optional)");
  const { status, body } = await getJson("https://integrate.api.nvidia.com/v1/models", { Authorization: `Bearer ${key}` });
  if (status !== 200) return bad(`HTTP ${status}`);
  const ids = body.data.map((m) => m.id);
  ok(`${ids.length} models listed`);
  const interesting = ids.filter((id) => /vision|vl|ocr|paddle|trellis|3d|clip|embed|nemotron.*(nano|vl)|llama-3\.2.*vision|phi.*vision|kazakh|kaz/i.test(id));
  info(interesting.join("\n    "));
}

console.log(`PUBLIC_BASE_URL=${process.env.PUBLIC_BASE_URL || "(empty)"}`);
for (const f of [checkOpenAI, checkEleven, checkNvidia]) {
  try { await f(); } catch (e) { bad(`${f.name}: ${e.message}`); }
}
