# My Electron App

## Overview

A premium‑looking Electron desktop application that provides:

- **Invisible overlay window** – frameless, transparent, always‑on‑top, protected from screen capture (`setContentProtection(true)` & `setWindowDisplayAffinity`).
- **Global hotkey** (`Ctrl+Shift+Space`) to start/stop microphone recording using `node-record-lpcm16`.
- **Whisper transcription** – the recorded `.wav` file is sent to OpenAI Whisper via the `openai` npm package.
- **Claude answer** – the transcribed text is streamed to Anthropic Claude (sonnet‑4‑20250514) and the response displayed in real‑time.
- **Floating HUD** – built with React + Tailwind CSS, shows the current question, Claude’s streaming answer and a status indicator (idle / recording / thinking).

## Tech Stack

- Electron (v30)
- React (v18) + Vite
- TypeScript
- Tailwind CSS
- `node-record-lpcm16` for audio capture
- `openai` npm package for Whisper
- `@anthropic-ai/sdk` for Claude
- `dotenv` for environment variables

## Project Structure

```
my-electron-app/
├─ src/                     # React source files
│   ├─ components/         # HUD component
│   ├─ main.tsx             # React entry point
│   └─ index.html
├─ electron.main.ts         # Main process – creates overlay, hotkey, IPC
├─ preload.ts               # Secure bridge between renderer & main
├─ recorder/                # Audio recording helper
├─ api/                    # Whisper & Claude wrappers
├─ tailwind.css            # Tailwind base styles
├─ tailwind.config.js      # Tailwind configuration
├─ vite.config.ts          # Vite + React plugin config
├─ tsconfig.json           # TypeScript config
├─ package.json            # Dependencies & scripts
└─ README.md               # **You are here**
```

## Setup

1. **Clone / copy the folder**
2. **Create a `.env` file** in the project root with your API keys:

```dotenv
OPENAI_API_KEY=your-openai-key
ANTHROPIC_API_KEY=your-anthropic-key
```

3. **Install dependencies**

```bash
npm install
```

## Development

```bash
npm run dev
```
- Starts the Vite dev server on `http://localhost:5173`.
- Launches Electron, which loads the dev server URL.
- The overlay window will appear on top of your screen (transparent). Press **Ctrl+Shift+Space** to start/stop recording.

## Building for Production

```bash
npm run build   # Build the React app
npm run start   # Run the packaged Electron app
```
You can later bundle the app with a tool like `electron-builder` or `electron-forge` if a standalone installer is desired.

## How It Works

1. **Hotkey** – registered in `electron.main.ts`; toggles recording state.
2. **Recording** – `node-record-lpcm16` writes a temporary `.wav` to the OS temp directory.
3. **Whisper** – Once recording stops, the file is sent to Whisper; the transcribed text is returned via IPC.
4. **Claude** – The transcription is streamed to Claude; each token is sent back to the renderer and displayed live.
5. **HUD** – React component listens for IPC messages (`question`, `answerChunk`, `status`) and updates UI.

## License

MIT – Feel free to modify and ship your own version.

---
*Enjoy the invisible overlay, hands‑free voice interaction, and AI‑powered answers!*
