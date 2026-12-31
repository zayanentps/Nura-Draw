const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  collabServerUrl: process.env.NURADRAW_COLLAB_URL || undefined,
  setTitle: (title) => {
    if (typeof title === 'string') {
      ipcRenderer.send('nuradraw:set-title', title.slice(0, 200));
    }
  },
  setDirty: (dirty) => {
    ipcRenderer.send('nuradraw:set-dirty', Boolean(dirty));
  },
  saveFile: (payload) => {
    if (!payload || typeof payload.filename !== 'string' || !payload.data) {
      return Promise.resolve({ saved: false });
    }
    return ipcRenderer.invoke('nuradraw:save-file', {
      filename: payload.filename,
      data: payload.data,
      mimeType: typeof payload.mimeType === 'string' ? payload.mimeType : undefined,
    });
  },
  onOpenFile: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_event, payload) => {
      if (payload && typeof payload.name === 'string' && payload.data) {
        cb(payload);
      }
    };
    ipcRenderer.on('nuradraw:open-file', handler);
    ipcRenderer.send('nuradraw:renderer-ready');
    return () => {
      ipcRenderer.removeListener('nuradraw:open-file', handler);
    };
  },
  convertCdrToSvg: (data, fileName) => {
    if (!data || typeof fileName !== 'string') {
      return Promise.resolve(null);
    }
    return ipcRenderer.invoke('nuradraw:convert-cdr-to-svg', {
      data,
      fileName,
    });
  },
});
