# Repository Map & Task Routing Guide

This file maps the codebase files to their functions and outlines exactly which file to check or modify for any given task. Refer to this map first to make targeted edits.

---

## File Registry (Who does What)

| File Path | Responsibility |
| :--- | :--- |
| **[main.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/main.ts)** | **Electron Backend Process**: Coordinates the native window lifecycle, registers the global recording hotkey (`Ctrl+Shift+Space`), handles IPC events, manages OpenAI Whisper transcription API calls, and handles Anthropic Claude streaming responses. |
| **[preload.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/preload.ts)** | **IPC Bridge**: Safely exposes native backend functions (like audio processing and status event subscriptions) to the frontend context through `window.electronAPI`. |
| **[src/App.tsx](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/src/App.tsx)** | **HUD React Frontend**: Manages local recording state, requests microphone access, captures audio via the `MediaRecorder` API, draws the smooth glowing 60fps canvas waveform, lists transcriptions, and displays Claude's streamed responses. |
| **[src/index.html](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/src/index.html)** | **Application Entry Page**: Contains the DOM root element (`<div id="root">`), external Google Fonts references, and Content Security Policy (CSP) headers. |
| **[tailwind.config.js](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/tailwind.config.js)** | **Tailwind Styling Config**: Configures the theme parameters, custom design tokens, and specifies the `Outfit` sans font family. |
| **[package.json](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/package.json)** | **Node Config**: Lists npm dependencies (like `@anthropic-ai/sdk`, `openai`, `react`) and build/dev runner scripts. |
| **[vite.config.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/vite.config.ts)** | **Vite Server Config**: Sets up the React development server port (`40000`) and controls output directory bundle compilation. |

---

## Task Routing Map (Where to make changes)

Consult this map when you receive a task. It tells you exactly which file you need to modify:

### 1. Window Sizing, Location, or Native Window Attributes
- **Target File**: **[main.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/main.ts)**
- **Where**: Inside `createWindow()` (change width/height, toggle frame, transparency, skipTaskbar, resizable, alwaysOnTop).

### 2. Global Shortcut / Hotkey Tweaks
- **Target File**: **[main.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/main.ts)**
- **Where**: Inside `app.whenReady().then()` where `globalShortcut.register` is called.

### 3. Whisper (OpenAI) or Claude (Anthropic) API Call Settings
- **Target File**: **[main.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/main.ts)**
- **Where**: Modify the `transcribeAudio()` (Whisper settings/model) or `askClaude()` (Claude model version, system prompt, temperature, max tokens) functions.

### 4. Audio Processing Logic on Backend
- **Target File**: **[main.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/main.ts)**
- **Where**: Modify the `process-audio` `ipcMain.handle` callback (change temporary directory location, file naming, extension format, or validation).

### 5. IPC Bridges and Preload Listeners
- **Target Files**:
  - Backend: **[main.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/main.ts)** (under IPC handler registering or webContents events).
  - Preload: **[preload.ts](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/preload.ts)** (expose new methods under `contextBridge.exposeInMainWorld`).
  - Frontend: **[src/App.tsx](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/src/App.tsx)** (under IPC `useEffect` listener block).

### 6. HUD UI Style, Colors, Layouts, Visualizer, or Mic States
- **Target File**: **[src/App.tsx](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/src/App.tsx)**
- **Where**: 
  - To modify recording/MediaRecorder behavior: `startRecording()` and `stopRecording()`.
  - To modify the soundwave rendering: look at the canvas visualizer `useEffect` loop.
  - To modify layout: look at the Tailwind layout code returned in the main render component.

### 7. Google Fonts, External Resources, or CSP Permissions
- **Target File**: **[src/index.html](file:///c:/Users/Lenovo/Downloads/ShadowAI/my-electron-app/src/index.html)**
- **Where**: The `<head>` block where `<link>` and `<meta http-equiv="Content-Security-Policy">` tags are placed.
