# Personal WhatsApp AI Assistant

A complete personal-learning WhatsApp auto-reply system using Node.js, Express, `whatsapp-web.js`, OpenAI, Socket.IO, n8n workflow examples, and a dark Tailwind dashboard.

This project is designed for normal personal usage only. It includes cooldowns, repeated-message protection, group ignoring, manual start/stop, basic authentication, and rate limiting. Do not use it for spam, bulk messaging, scraping, or unsolicited automation.

## What Is Included

- WhatsApp Web QR login with persistent local sessions
- OpenAI-powered short natural replies
- Real-time dashboard over Socket.IO
- Live QR, connection status, recent chats, message logs, and stats
- Bot enable/disable toggle
- Contact rules and cooldown protection
- Conversation memory per contact
- Reply approval queue for draft-before-send workflows
- Persona presets including professional, Telugu friend, study, and short reply
- Reminder dashboard plus `!remind 10m text` WhatsApp command
- Image understanding toggle for OpenAI/Gemini vision-capable models
- Optional MongoDB logging
- File-based fallback logs in `logs/messages.ndjson`
- Future-ready media fields for voice notes and image understanding
- n8n workflow JSON examples in `workflows/`

## Folder Structure

```text
server/      Express, WhatsApp Web, OpenAI, MongoDB, REST API, Socket.IO
client/      Vite React Tailwind dashboard
workflows/   Importable n8n workflow examples
sessions/    WhatsApp Web session files
database/    Mongo notes and optional init placeholder
logs/        Application and message logs
```

## Requirements

- Node.js 20+
- A personal WhatsApp account
- OpenAI API key
- MongoDB optional, local or Atlas. MongoDB Compass is useful for viewing the data.
- n8n optional, for importing workflows

## Local Setup

1. Install dependencies:

```bash
npm run install:all
```

2. Copy environment file:

```bash
copy .env.example server\.env
```

3. Edit `server/.env` and set:

```env
OPENAI_API_KEY=sk-your-key
MONGODB_URI=mongodb://127.0.0.1:27017/whatsapp_ai_assistant
BASIC_AUTH_USER=admin
BASIC_AUTH_PASSWORD=use-a-real-password
BOT_ENABLED=false
REPLY_APPROVAL_ENABLED=false
IMAGE_UNDERSTANDING_ENABLED=false
PERSONA_PRESET=friendly
```

If you use MongoDB Compass locally, connect Compass to the same URI:

```text
mongodb://127.0.0.1:27017/whatsapp_ai_assistant
```

Compass is only the database viewer. The backend still reads the connection from `server/.env`.

4. Start the backend:

```bash
npm run dev:server
```

5. Start the dashboard in a second terminal:

```bash
npm run dev:client
```

6. Open:

```text
http://localhost:5173
```

7. Log in with your dashboard basic auth credentials, scan the WhatsApp QR, then enable the bot when you are ready.

For a single production server, build the dashboard first:

```bash
npm run build
npm start
```

When `client/dist` exists, Express serves the dashboard and API from the same backend process.

## AI API Integration

The backend supports OpenAI, Gemini, and Ollama. Choose one in `server/.env`:

```env
AI_PROVIDER=openai
OPENAI_API_KEY=sk-your-key
OPENAI_MODEL=gpt-4o-mini
```

or:

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your-gemini-key
GEMINI_MODEL=gemini-2.5-flash
```

or local Ollama:

```env
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1
```

For OpenAI, the backend uses the official OpenAI JavaScript SDK and the Responses API:

```js
const response = await openai.responses.create({
  model: process.env.OPENAI_MODEL,
  instructions,
  input,
  max_output_tokens: 120
});
```

For Gemini, the backend uses Google's `@google/genai` SDK and `models.generateContent`:

```js
const response = await gemini.models.generateContent({
  model: process.env.GEMINI_MODEL,
  contents,
  config: { systemInstruction, maxOutputTokens: 120 }
});
```

For Ollama, the backend calls your local Ollama HTTP API:

```js
await fetch('http://localhost:11434/api/generate', {
  method: 'POST',
  body: JSON.stringify({ model: 'llama3.1', prompt, stream: false })
});
```

The app keeps model choice configurable with `OPENAI_MODEL`, `GEMINI_MODEL`, or `OLLAMA_MODEL`.

## Ollama Local Test

1. Install Ollama from:

```text
https://ollama.com/download
```

2. Pull a small model:

```bash
ollama pull llama3.1
```

If your PC is low on RAM, use:

```bash
ollama pull llama3.2:3b
```

and set:

```env
OLLAMA_MODEL=llama3.2:3b
```

3. Test Ollama:

```bash
ollama run llama3.1
```

4. Set `server/.env`:

```env
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1
```

5. Restart the backend:

```bash
npm run dev:server
```

Official references used:

- https://platform.openai.com/docs/api-reference/responses
- https://platform.openai.com/docs/libraries/javascript
- https://ai.google.dev/api/generate-content
- https://googleapis.github.io/js-genai/

## Dashboard API

All API routes are under `/api`. Basic auth is enabled unless `DISABLE_BASIC_AUTH=true`.

- `GET /api/health`
- `GET /api/status`
- `GET /api/messages?limit=50`
- `GET /api/rules`
- `POST /api/rules/:contactId`
- `GET /api/settings`
- `POST /api/settings`
- `POST /api/bot/toggle`
- `POST /api/test-ai`
- `GET /api/approvals`
- `POST /api/approvals/:id/approve`
- `POST /api/approvals/:id/reject`
- `GET /api/reminders`
- `POST /api/reminders`
- `DELETE /api/reminders/:id`
- `POST /api/send` disabled by default unless `ALLOW_OUTBOUND_API_SEND=true`

## Assistant Features

Approval mode drafts replies instead of sending immediately:

```env
REPLY_APPROVAL_ENABLED=true
```

Image understanding works with OpenAI or Gemini vision-capable models:

```env
IMAGE_UNDERSTANDING_ENABLED=true
```

Persona presets:

```env
PERSONA_PRESET=telugu_friend
```

Supported values: `friendly`, `professional`, `telugu_friend`, `study`, `short`.

Reminder command:

```text
!remind 10m call mom
```

You can also schedule reminders from the dashboard if you know the WhatsApp `chatId`.

## n8n Setup

Open n8n, choose **Import from File**, and import any JSON file from `workflows/`.

Recommended order:

1. `whatsapp-openai-reply.json`
2. `auto-logging-messages.json`
3. `daily-summaries.json`
4. `schedule-reminders.json`
5. `gmail-notifications.json`
6. `ai-moderation.json`

Set these n8n credentials or environment variables:

- `OPENAI_API_KEY`
- `ASSISTANT_API_BASE=http://localhost:4000`
- `ASSISTANT_BASIC_AUTH=Basic base64(username:password)`
- Gmail OAuth credential for Gmail workflows

## Deployment Notes

WhatsApp Web automation works best on a VPS or local PC. Some PaaS hosts sleep, block Chromium, or reset session storage.

### Local PC

Use the local setup above. Keep the terminal running and avoid deleting `sessions/`.

### VPS Server

1. Install Node.js 20+, Chrome dependencies, and PM2.
2. Upload the project.
3. Run `npm run install:all`.
4. Copy `.env.example` to `server/.env`.
5. Start with `pm2 start server/src/index.js --name whatsapp-ai`.
6. Use Nginx as a reverse proxy if exposing the dashboard.
7. Protect access with HTTPS and strong basic auth.

### Render

Render can run the Express server, but persistent WhatsApp sessions may reset unless you attach persistent disk. Use a paid instance, add a disk mounted to the project path, set env vars, and use:

```bash
npm run install:all && npm run build
```

Start command:

```bash
npm start
```

### Railway

Railway can run the backend, but WhatsApp session persistence depends on volume support. Configure env vars, add a persistent volume for `sessions/`, and use the same build and start commands as Render.

## Troubleshooting

- QR keeps changing: ensure `sessions/` is writable and persistent.
- No AI replies: check `OPENAI_API_KEY`, `BOT_ENABLED`, cooldown, group ignore, and dashboard logs.
- Dashboard cannot connect: confirm backend is on `PORT=4000` and `CLIENT_ORIGIN=http://localhost:5173`.
- MongoDB fails: leave `MONGODB_URI` blank to use file/in-memory fallback.
- WhatsApp disconnects: restart the server and scan QR again if the session was invalidated.
- Chromium errors on Linux: install required system libraries or use a VPS image with Chrome dependencies.

## Safety Defaults

- Bot starts disabled by default.
- Groups are ignored by default.
- API outbound send is disabled by default.
- Cooldown and duplicate-message windows are enabled.
- Basic auth and rate limiting protect the dashboard API.
