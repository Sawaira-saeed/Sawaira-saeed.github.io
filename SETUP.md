# SxBot — AI Chatbot Setup Guide

A RAG (Retrieval-Augmented Generation) chatbot that answers questions about
Sawaira Saeed's skills, projects, experience, and certifications. It speaks in
the first person as Sawaira and only uses verified information from
`knowledge.json`.

---

## How It Works (for your project report / viva)

```
Visitor asks a question
        │
        ▼
┌───────────────────────────┐
│  js/chatbot.js (widget)   │   ← floating button, chat window, suggestions
└───────────┬───────────────┘
            │  POST / /.netlify/functions/chat
            ▼
┌───────────────────────────┐
│ netlify/functions/chat.js │   ← Netlify Function (serverless)
│                           │
│  1. Validate input        │
│  2. Rate-limit per IP     │
│  3. Embed the question    │   ← Gemini embedding API (gemini-embedding-001)
│  4. Retrieve top-5 chunks │   ← cosine similarity + keyword boost
│  5. Generate answer       │   ← Groq (llama-3.3-70b-versatile)
│  6. Fallback if Groq fails│   ← Gemini (gemini-3.5-flash-lite)
│  7. Return JSON response  │
└───────────────────────────┘
```

**RAG Pipeline:**

| Stage | What happens | Where |
|-------|-------------|-------|
| **1. Knowledge base** | Facts about Sawaira are written as chunks in `knowledge.json` | You edit this file |
| **2. Embeddings** | Each chunk is converted to a 768-dimension vector using Gemini's embedding API | `build-embeddings.mjs` (run once, offline) |
| **3. Vector store** | Chunks + vectors saved to `kb.json` | Committed to repo, loaded by the function |
| **4. Query embedding** | Visitor's question is embedded at runtime | Inside `chat.js` |
| **5. Retrieval** | Cosine similarity finds the top-5 most relevant chunks | Inside `chat.js` |
| **6. Generation** | Groq LLM writes a natural answer using only those chunks | Inside `chat.js` |
| **7. Fallback** | If Groq is down, Gemini generates the answer instead | Inside `chat.js` |

**Why RAG instead of a plain chatbot?**
- The bot only answers from verified facts — no hallucinations.
- You can update `knowledge.json` and rebuild without retraining anything.
- Cheap: each query uses one embedding call + one LLM call.

---

## Prerequisites

1. **Node.js 20+** — download from <https://nodejs.org> (install the LTS version)
2. **A Groq API key** (free) — get one at <https://console.groq.com/keys>
3. **A Gemini API key** (free) — get one at <https://aistudio.google.com/apikey>
4. **A GitHub account** (you already have one: `Sawaira-saeed`)
5. **A Netlify account** (free) — sign up at <https://app.netlify.com> using your GitHub account

---

## Step 1 — Install dependencies

Open a terminal in the `sawaira-portfolio` folder and run:

```bash
npm install
```

This installs `dotenv` (used only by the embedding script to read `.env`).

---

## Step 2 — Add your API keys locally

Create a file named `.env` in the `sawaira-portfolio` folder (this file is
gitignored and will never be committed):

```
GROQ_API_KEY=your_groq_key_here
GEMINI_API_KEY=your_gemini_key_here
```

> **IMPORTANT:** Never share these keys, never commit `.env`, and never put them
> in any frontend file. The `.gitignore` file already excludes `.env`.

---

## Step 3 — Build the embedding index

This converts `knowledge.json` into `netlify/functions/kb.json` with vector
embeddings. Run:

```bash
npm run build:embeddings
```

You should see output like:

```
✓ Loaded 34 chunks from knowledge.json
✓ Embedded chunk 1/34 ...
✓ Embedded chunk 34/34
✓ Wrote netlify/functions/kb.json (34 chunks, 768 dimensions)
```

If you get an error about `GEMINI_API_KEY`, go back to Step 2.

> **When to rebuild:** Any time you edit `knowledge.json`, re-run this command
> and commit the updated `kb.json`.

---

## Step 4 — Test locally

Start the Netlify dev server:

```bash
npm run dev
```

This runs `netlify dev` which serves your static site AND the serverless
function on <http://localhost:8888>.

1. Open <http://localhost:8888> in your browser.
2. Click the chat button (bottom-right corner).
3. Ask a question like "What are your skills?" or "Tell me about PsyTrack".
4. The bot should respond in first person as Sawaira.

If the bot doesn't appear, check the browser console (F12) for errors.

To stop the server, press `Ctrl + C` in the terminal.

---

## Step 5 — Push to GitHub

If you haven't already pushed the chatbot files:

```bash
git add netlify/ css/chatbot.css js/chatbot.js knowledge.json netlify.toml package.json .gitignore .env.example SETUP.md
git commit -m "Add RAG chatbot (SxBot) with Netlify Function backend"
git push origin main
```

> **Do NOT commit `.env`** — it contains your API keys. The `.gitignore` file
> already prevents this.

---

## Step 6 — Deploy on Netlify (Git-based)

1. Go to <https://app.netlify.com> and log in with GitHub.
2. Click **Add new site** → **Import an existing project**.
3. Choose your `Sawaira-saeed` repository (or whichever repo holds this portfolio).
4. Netlify auto-detects settings from `netlify.toml`:
   - **Build command:** (none needed — static site)
   - **Publish directory:** `.`
   - **Functions directory:** `netlify/functions`
5. Click **Deploy site**.

Netlify will build and deploy your site. You'll get a URL like
`https://sawaira-saeed.netlify.app`.

---

## Step 7 — Add API keys to Netlify

**This is critical — the chatbot will not work without this step.**

1. In Netlify, go to **Site settings** → **Environment variables**.
2. Click **Add a variable** and add:

   | Key | Value |
   |-----|-------|
   | `GROQ_API_KEY` | your Groq API key |
   | `GEMINI_API_KEY` | your Gemini API key |

3. Click **Save**.
4. Go to **Deploys** → click **Trigger deploy** → **Deploy site** to rebuild
   with the new environment variables.

---

## Step 8 — Test the live chatbot

1. Visit your Netlify URL (e.g., `https://sawaira-saeed.netlify.app`).
2. Click the chat button and ask questions.
3. Try the suggestion chips: "What are your skills?", "Tell me about PsyTrack",
   "What's your education?", "How can I contact you?".

If the bot returns an error, check the Netlify function logs:
**Functions** tab → click `chat` → view logs.

---

## Step 9 — Update the og:url meta tag

In `index.html`, find this line:

```html
<meta property="og:url" content="https://sawaira-saeed.github.io/" />
```

Change it to your Netlify URL:

```html
<meta property="og:url" content="https://sawaira-saeed.netlify.app/" />
```

Commit and push the change.

---

## Updating the Knowledge Base

When you want to add, edit, or remove facts about Sawaira:

1. Edit `knowledge.json` — add/modify chunks. Each chunk needs:
   ```json
   {
     "id": "unique-id",
     "title": "Short Title",
     "keywords": ["relevant", "search", "terms"],
     "text": "The factual text the bot will use to answer questions."
   }
   ```
2. Rebuild embeddings:
   ```bash
   npm run build:embeddings
   ```
3. Commit both files:
   ```bash
   git add knowledge.json netlify/functions/kb.json
   git commit -m "Update knowledge base"
   git push origin main
   ```
4. Netlify auto-deploys on push. The updated bot is live in ~1 minute.

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `npm run build:embeddings` fails with API key error | Make sure `.env` exists with `GEMINI_API_KEY` set. Run `node -e "require('dotenv').config(); console.log(!!process.env.GEMINI_API_KEY)"` to verify. |
| Chatbot says "I'm having trouble connecting" | API keys not set in Netlify env vars (Step 7), or Groq/Gemini is down. Check Netlify function logs. |
| Chatbot returns 403 Forbidden | Your Netlify URL isn't in the allowed origins. The function auto-allows `*.netlify.app` — if you set a custom domain, add it to the `ALLOWED_ORIGINS` array in `netlify/functions/chat.js`. |
| Chatbot returns 429 Too Many Requests | Rate limit is 10 messages per minute per IP. Wait 60 seconds. |
| Chatbot returns 503 Service Unavailable | `kb.json` not found. Run `npm run build:embeddings` and commit the file. |
| `netlify dev` doesn't start | Install the Netlify CLI: `npm install -g netlify-cli` |
| Chat button doesn't appear | Check browser console (F12). Make sure `css/chatbot.css` and `js/chatbot.js` are linked in `index.html`. |
| Bot gives wrong answers | Edit `knowledge.json` with correct facts, rebuild, and redeploy. The bot only knows what's in the knowledge base. |

---

## File Overview

```
sawaira-portfolio/
├── index.html                  ← links chatbot.css + chatbot.js (2 lines added)
├── knowledge.json              ← YOU EDIT THIS — facts about Sawaira
├── build-embeddings.mjs        ← run once to generate kb.json
├── netlify.toml                ← Netlify config (functions, redirects)
├── package.json                ← npm scripts
├── .env.example                ← template for .env (copy to .env, add keys)
├── .env                        ← YOUR API KEYS (gitignored, never committed)
├── .gitignore                  ← excludes .env, node_modules, .netlify
├── css/
│   └── chatbot.css             ← chatbot widget styles (sxbot- prefix)
├── js/
│   └── chatbot.js              ← chatbot widget logic (sxbot- prefix)
└── netlify/
    └── functions/
        ├── chat.js             ← serverless RAG backend
        └── kb.json             ← GENERATED by build-embeddings.mjs (committed)
```

---

## Privacy & Security Notes

- API keys live only in Netlify environment variables — never in frontend code.
- The bot never logs or returns API keys or raw provider errors.
- Rate limiting: 10 messages/minute per IP address.
- Input validation: max 500 characters, history roles restricted to
  `user`/`assistant`.
- Origin check: only your Netlify URL, `*.netlify.app`, and `localhost` can
  call the function.
- The bot answers only from `knowledge.json` — it will decline off-topic
  questions.
- No visitor data is stored. Chat history is kept only in the visitor's browser
  sessionStorage (cleared when the tab closes).