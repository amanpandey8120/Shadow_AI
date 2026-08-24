// preload.ts
import { contextBridge, ipcRenderer } from 'electron';

// Expose safe APIs to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  processAudio: (arrayBuffer: ArrayBuffer) => ipcRenderer.invoke('process-audio', arrayBuffer),
  onToggleRecording: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('toggle-recording', subscription);
    return () => {
      ipcRenderer.removeListener('toggle-recording', subscription);
    };
  },
  onStatusUpdate: (callback: (status: string) => void) => {
    const subscription = (_event: any, status: string) => callback(status);
    ipcRenderer.on('status-update', subscription);
    return () => {
      ipcRenderer.removeListener('status-update', subscription);
    };
  },
  onTranscript: (callback: (text: string) => void) => {
    const subscription = (_event: any, text: string) => callback(text);
    ipcRenderer.on('transcript', subscription);
    return () => {
      ipcRenderer.removeListener('transcript', subscription);
    };
  },
  onClaudeResponse: (callback: (chunk: string) => void) => {
    const subscription = (_event: any, chunk: string) => callback(chunk);
    ipcRenderer.on('claude-response', subscription);
    return () => {
      ipcRenderer.removeListener('claude-response', subscription);
    };
  },
});

