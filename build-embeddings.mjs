// ============================================================
// build-embeddings.mjs
// Reads knowledge.json, embeds each chunk with Gemini, writes kb.json
// Usage:  node --env-file=.env build-embeddings.mjs   (Node 20.6+)
//   or:   node build-embeddings.mjs   (if GEMINI_API_KEY already in env)
// ============================================================

import fs from "node:fs";
import { URL } from "node:url";

const EMBED_MODEL = "gemini-embedding-001";
const EMBED_DIM = 768;

// --- load .env manually if needed (fallback for older Node) ---
function loadDotenv() {
  if (process.env.GEMINI_API_KEY) return;
  try {
    const envPath = new URL("./.env", import.meta.url);
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split("\n")) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch (e) { /* no .env, that's ok */ }
}
loadDotenv();

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) {
  console.error("ERROR: GEMINI_API_KEY not found.");
  console.error("Create a .env file with GEMINI_API_KEY=your_key, then run:");
  console.error("  node --env-file=.env build-embeddings.mjs");
  process.exit(1);
}

// --- load knowledge.json ---
const kbPath = new URL("./knowledge.json", import.meta.url);
const raw = fs.readFileSync(kbPath, "utf8");
const knowledge = JSON.parse(raw);
const chunks = knowledge.chunks || [];
if (!chunks.length) {
  console.error("ERROR: no chunks found in knowledge.json");
  process.exit(1);
}
console.log(`Found ${chunks.length} chunks. Embedding with ${EMBED_MODEL} (${EMBED_DIM}-dim)...`);

// --- embed one text ---
async function embed(text, taskType) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent?key=${encodeURIComponent(KEY)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: EMBED_DIM,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Embedding HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const vec = data?.embedding?.values;
  if (!Array.isArray(vec)) throw new Error("No vector in response");
  return vec;
}

// --- normalize ---
function normalize(vec) {
  let mag = 0;
  for (const v of vec) mag += v * v;
  mag = Math.sqrt(mag);
  if (mag === 0) return vec;
  return vec.map(v => v / mag);
}

// --- main ---
async function main() {
  const out = [];
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    process.stdout.write(`  [${i + 1}/${chunks.length}] ${c.id} ... `);
    try {
      const vec = await embed(`${c.title}. ${c.text}`, "RETRIEVAL_DOCUMENT");
      out.push({
        id: c.id,
        title: c.title,
        keywords: c.keywords || [],
        text: c.text,
        vector: normalize(vec),
      });
      console.log("ok");
    } catch (e) {
      console.error("FAILED");
      console.error("   " + e.message);
      process.exit(1);
    }
    // small delay to be gentle on rate limits
    if (i < chunks.length - 1) await new Promise(r => setTimeout(r, 250));
  }

  const kbPathOut = new URL("./netlify/functions/kb.json", import.meta.url);
  fs.writeFileSync(kbPathOut, JSON.stringify({ chunks: out }, null, 2));
  console.log(`\nDone! Wrote ${out.length} embedded chunks to netlify/functions/kb.json`);
  console.log("You can now commit kb.json and deploy.");
}

main().catch(e => {
  console.error("Fatal:", e.message);
  process.exit(1);
});