export type DesktopRuntime = 'electron' | 'tauri' | 'web';

export interface DesktopBridgeAPI {
  platform?: string;
  collabServerUrl?: string;
  setTitle?: (title: string) => void;
  setDirty?: (dirty: boolean) => void;
  saveFile?: (payload: {
    filename: string;
    data: ArrayBuffer;
    mimeType?: string;
  }) => Promise<{ saved: boolean; canceled?: boolean; filePath?: string }>;
  onOpenFile?: (
    cb: (payload: { name: string; data: ArrayBuffer }) => void
  ) => (() => void) | void;
  convertCdrToSvg?: (
    data: ArrayBuffer,
    fileName: string
  ) => Promise<string | null>;
}

declare global {
  interface Window {
    electronAPI?: DesktopBridgeAPI;
    __TAURI_INTERNALS__?: unknown;
  }
}

export function getDesktopRuntime(): DesktopRuntime {
  if (typeof window === 'undefined') return 'web';
  if (window.electronAPI) return 'electron';
  if (window.__TAURI_INTERNALS__) return 'tauri';
  if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) {
    return 'electron';
  }
  return 'web';
}

export function isDesktopApp(): boolean {
  return getDesktopRuntime() !== 'web';
}

export function isFileOrigin(): boolean {
  return typeof window !== 'undefined' && window.location?.protocol === 'file:';
}

export function syncDesktopWindowTitle(documentName: string, isDirty = false): void {
  if (typeof document === 'undefined') return;
  const cleanName = documentName?.trim() || 'Untitled-1';
  const title = `NuraDraw - ${cleanName}${isDirty ? ' *' : ''}`;
  document.title = title;
  if (typeof window !== 'undefined') {
    window.electronAPI?.setTitle?.(title);
  }
}

export function syncDesktopDirtyState(isDirty: boolean): void {
  if (typeof window === 'undefined') return;
  window.electronAPI?.setDirty?.(isDirty);
}

export type DesktopSaveOutcome = 'saved' | 'canceled' | 'unavailable';

export async function tryNativeDesktopSave(
  blob: Blob,
  filename: string
): Promise<DesktopSaveOutcome> {
  if (typeof window === 'undefined' || !window.electronAPI?.saveFile) {
    return 'unavailable';
  }
  try {
    const buffer = await blob.arrayBuffer();
    const res = await window.electronAPI.saveFile({
      filename,
      data: buffer,
      mimeType: blob.type || 'application/octet-stream',
    });
    if (res?.saved) return 'saved';
    if (res?.canceled) return 'canceled';
    return 'unavailable';
  } catch (err) {
    console.warn('Native desktop save failed, falling back to browser save:', err);
    return 'unavailable';
  }
}

export function registerDesktopFileOpenHandler(
  onFile: (file: File) => void
): () => void {
  if (typeof window === 'undefined' || !window.electronAPI?.onOpenFile) {
    return () => {};
  }
  const unsubscribe = window.electronAPI.onOpenFile((payload) => {
    if (!payload?.data || !payload?.name) return;
    const file = new File([payload.data], payload.name);
    onFile(file);
  });
  return typeof unsubscribe === 'function' ? unsubscribe : () => {};
}

export async function tryNativeDesktopCdrToSvg(
  file: File
): Promise<string | null> {
  if (typeof window === 'undefined' || !window.electronAPI?.convertCdrToSvg) {
    return null;
  }
  try {
    const buf = await file.arrayBuffer();
    const svg = await window.electronAPI.convertCdrToSvg(buf, file.name);
    return typeof svg === 'string' && svg.includes('<svg') ? svg : null;
  } catch (err) {
    console.warn('Desktop CDR backend converter failed, using built-in vector parser:', err);
    return null;
  }
}
