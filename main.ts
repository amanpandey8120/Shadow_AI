// main.ts
import { app, BrowserWindow, ipcMain, globalShortcut } from 'electron';
import path from 'path';
import fs, { promises as fsPromises } from 'fs';
import os from 'os';
import { config } from 'dotenv';
import { OpenAI } from 'openai';
import Anthropic from '@anthropic-ai/sdk';

// Load environment variables from project root
config({ path: path.resolve(__dirname, '..', '.env') });

const isDev = !!process.env.VITE_DEV_SERVER_URL;

// Validate required environment variables before initializing clients
if (!process.env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY is not set. Create a .env file with your OpenAI API key.');
  if (!isDev) process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY is not set. Create a .env file with your Anthropic API key.');
  if (!isDev) process.exit(1);
}

let mainWindow: BrowserWindow | null = null;

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || '' });
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' });

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 450,
    height: 350,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Content protection & display affinity (prevent screen capture)
  mainWindow.setContentProtection(true);
  // On Windows, setWindowDisplayAffinity prevents screenshots
  // @ts-ignore – the API exists on Windows builds
  if (process.platform === 'win32' && typeof (mainWindow as any).setWindowDisplayAffinity === 'function') {
    // 0 = NONE, 1 = MONITOR, 2 = WINDOW (protect window)
    // Using 2 to hide from screen capture tools
    (mainWindow as any).setWindowDisplayAffinity(2);
  }

  const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
  if (VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(VITE_DEV_SERVER_URL);
  } else {
    const indexPath = path.join(__dirname, 'index.html');
    mainWindow.loadFile(indexPath);
  }

  // Remove menu bar
  mainWindow.setMenuBarVisibility(false);
}

app.whenReady().then(() => {
  createWindow();

  // Register global hotkey with fallback
  const primaryHotkey = 'CommandOrControl+Shift+Space';
  const fallbackHotkey = 'CommandOrControl+Alt+Space';
  const success = globalShortcut.register(primaryHotkey, () => {
    toggleRecording();
  });
  if (!success) {
    console.warn(`Failed to register primary hotkey "${primaryHotkey}", trying fallback "${fallbackHotkey}"`);
    const fallbackSuccess = globalShortcut.register(fallbackHotkey, () => {
      toggleRecording();
    });
    if (fallbackSuccess) {
      console.log(`Fallback hotkey "${fallbackHotkey}" registered successfully`);
    } else {
      console.error(`Failed to register any hotkey. Recording can only be triggered via IPC.`);
    }
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

function toggleRecording() {
  mainWindow?.webContents.send('toggle-recording');
}

async function transcribeAudio(filePath: string): Promise<string> {
  const response = await openai.audio.transcriptions.create({
    file: fs.createReadStream(filePath) as any,
    model: 'whisper-1',
  });
  return response.text;
}

async function askClaude(prompt: string) {
  const anthropicInstance = anthropic as any;
  const stream = await anthropicInstance.messages.create({
    model: 'claude-3-5-sonnet-20240620', // use modern sonnet
    max_tokens: 1024,
    temperature: 0,
    stream: true,
    messages: [{ role: 'user', content: prompt }],
  });

  for await (const event of stream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      mainWindow?.webContents.send('claude-response', event.delta.text);
    }
  }
  mainWindow?.webContents.send('status-update', 'idle');
}

// IPC handler to process the raw audio buffer from renderer
ipcMain.handle('process-audio', async (event, arrayBuffer: ArrayBuffer) => {
  mainWindow?.webContents.send('status-update', 'thinking');
  const buffer = Buffer.from(arrayBuffer);
  const tempPath = path.join(os.tmpdir(), `record-${Date.now()}.webm`);
  
  try {
    await fsPromises.writeFile(tempPath, buffer);
    const text = await transcribeAudio(tempPath);
    mainWindow?.webContents.send('transcript', text);
    
    // Trigger Claude ask in background
    askClaude(text).catch((err) => {
      console.error('Error during Claude streaming:', err);
      mainWindow?.webContents.send('status-update', 'idle');
    });
    
    return { success: true };
  } catch (error: any) {
    console.error('Error processing audio in main process:', error);
    mainWindow?.webContents.send('status-update', 'idle');
    return { success: false, error: error.message };
  } finally {
    // Asynchronously delete the file
    fsPromises.unlink(tempPath).catch(() => {});
  }
});

