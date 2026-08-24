---
name: electron-audio-hud
description: Guidelines and instructions for working on the Electron Audio HUD app.
---

# Electron Audio HUD Skill

This skill contains instructions and best practices for developing and maintaining the Electron Audio HUD application.

## Key Architecture

### 1. Transparent Floating Window
- The main window is configured in [main.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/main.ts) with `width: 450, height: 350`, `transparent: true`, `frame: false`, and `alwaysOnTop: true`.
- The renderer body is styled with `bg-transparent`. The interface itself is a glassmorphic floating card.
- Dragging is enabled via standard Electron CSS region tagging. The header has `[webkit-app-region:drag]`, and interactive elements within it have `[webkit-app-region:no-drag]`.

### 2. Audio Capture
- **Avoid Host-Level Spawns**: Do not spawn command-line audio recorders (like `node-record-lpcm16` or SoX), which require system binary dependencies and frequently fail on Windows.
- **Renderer Recording**: Capture user voice using the standard Web Audio API and `MediaRecorder` (configured with `audio/webm`) inside [App.tsx](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/src/App.tsx).
- **IPC Handover**: Send the recorded audio raw bytes from the renderer to the main process using `window.electronAPI.processAudio(arrayBuffer)`.

### 3. IPC Communication Channels
- `process-audio` (Renderer -> Main): Receives the array buffer, writes it to a temporary file, transcribes via Whisper, and triggers the Claude prompt.
- `toggle-recording` (Main -> Renderer): Triggered by the global shortcut `Ctrl+Shift+Space` in the main process, notifying the renderer to toggle microphone recording.
- `status-update` (Main -> Renderer): Updates the state representation (`idle` | `recording` | `thinking` | `responding`).
- `transcript` (Main -> Renderer): Transmits the final transcribed prompt from Whisper to the UI.
- `claude-response` (Main -> Renderer): Streams Claude responses chunk-by-chunk to the UI.

## Build and Execution
- **Run Developer Server**: `npm run dev`
- **Build Production Bundles**: `npm run build` (runs `vite build` followed by `npx tsc`).
