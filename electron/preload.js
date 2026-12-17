const { contextBridge, ipcRenderer, webUtils } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('hizli', {
  getPathForFile: (file) => webUtils.getPathForFile(file),
  mediaUrl: (filePath) => `hizli-media://local?path=${encodeURIComponent(filePath || '')}`,

  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggleMaximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized')
  },

  files: {
    pickFiles: (filters) => ipcRenderer.invoke('files:pick', filters),
    pickFolder: (defaultPath) => ipcRenderer.invoke('files:pickFolder', defaultPath),
    inspect: (paths) => ipcRenderer.invoke('files:inspect', paths),
    openFile: (filePath) => ipcRenderer.invoke('files:open', filePath),
    revealInFolder: (filePath) => ipcRenderer.invoke('files:reveal', filePath),
    readClipboardText: () => ipcRenderer.invoke('clipboard:readText'),
    readClipboardImage: () => ipcRenderer.invoke('clipboard:readImage'),
    copyText: (text) => ipcRenderer.invoke('clipboard:writeText', text)
  },

  downloads: {
    list: () => ipcRenderer.invoke('downloads:list'),
    enqueue: (payload) => ipcRenderer.invoke('downloads:enqueue', payload),
    retry: (id) => ipcRenderer.invoke('downloads:retry', id),
    cancelOrRemove: (id) => ipcRenderer.invoke('downloads:cancelOrRemove', id),
    clearFinished: () => ipcRenderer.invoke('downloads:clearFinished'),
    openFolder: (id, kind) => ipcRenderer.invoke('downloads:openFolder', id, kind)
  },

  jobs: {
    list: () => ipcRenderer.invoke('jobs:list'),
    enqueue: (payload) => ipcRenderer.invoke('jobs:enqueue', payload),
    cancelOrRemove: (id) => ipcRenderer.invoke('jobs:cancelOrRemove', id),
    clearFinished: () => ipcRenderer.invoke('jobs:clearFinished')
  },

  library: {
    list: () => ipcRenderer.invoke('library:list'),
    remove: (id) => ipcRenderer.invoke('library:remove', id),
    clear: () => ipcRenderer.invoke('library:clear')
  },

  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', patch)
  },

  system: {
    getExplorerMenu: () => ipcRenderer.invoke('system:getExplorerMenu'),
    setExplorerMenu: (enabled) => ipcRenderer.invoke('system:setExplorerMenu', enabled)
  },

  pdf: {
    inspect: (filePath) => ipcRenderer.invoke('pdf:inspect', filePath),
    readBytes: (filePath) => ipcRenderer.invoke('pdf:readBytes', filePath),
    merge: (payload) => ipcRenderer.invoke('pdf:merge', payload),
    split: (payload) => ipcRenderer.invoke('pdf:split', payload),
    imagesToPdf: (payload) => ipcRenderer.invoke('pdf:imagesToPdf', payload),
    compressStructural: (filePath) => ipcRenderer.invoke('pdf:compressStructural', filePath),
    saveRendered: (payload) => ipcRenderer.invoke('pdf:saveRendered', payload)
  },

  qr: {
    decodeFile: (filePath) => ipcRenderer.invoke('qr:decodeFile', filePath),
    decodeClipboard: () => ipcRenderer.invoke('qr:decodeClipboard'),
    generate: (payload) => ipcRenderer.invoke('qr:generate', payload),
    save: (payload) => ipcRenderer.invoke('qr:save', payload)
  },

  metadata: {
    inspect: (filePath) => ipcRenderer.invoke('metadata:inspect', filePath),
    strip: (filePath) => ipcRenderer.invoke('metadata:strip', filePath)
  },

  archive: {
    inspect: (filePath) => ipcRenderer.invoke('archive:inspect', filePath),
    create: (payload) => ipcRenderer.invoke('archive:create', payload),
    extract: (filePath) => ipcRenderer.invoke('archive:extract', filePath)
  },

  editor: {
    saveImage: (payload) => ipcRenderer.invoke('editor:saveImage', payload),
    trimVideo: (payload) => ipcRenderer.invoke('editor:trimVideo', payload)
  },

  health: {
    get: () => ipcRenderer.invoke('health:get'),
    updateYtDlp: () => ipcRenderer.invoke('health:updateYtDlp'),
    testBridge: () => ipcRenderer.invoke('health:testBridge')
  },

  updater: {
    getState: () => ipcRenderer.invoke('updater:getState'),
    check: () => ipcRenderer.invoke('updater:check'),
    download: () => ipcRenderer.invoke('updater:download'),
    cancel: () => ipcRenderer.invoke('updater:cancel'),
    install: () => ipcRenderer.invoke('updater:install'),
    openReleasePage: (url) => ipcRenderer.invoke('updater:openReleasePage', url)
  },

  onDownload: (cb) => subscribe('event:download', cb),
  onDownloadRemoved: (cb) => subscribe('event:downloadRemoved', cb),
  onDownloadsCleared: (cb) => subscribe('event:downloadsCleared', cb),
  onJob: (cb) => subscribe('event:job', cb),
  onJobRemoved: (cb) => subscribe('event:jobRemoved', cb),
  onJobsCleared: (cb) => subscribe('event:jobsCleared', cb),
  onLibrary: (cb) => subscribe('event:library', cb),
  onSettings: (cb) => subscribe('event:settings', cb),
  onNavigate: (cb) => subscribe('app:navigate', cb),
  onOpenFiles: (cb) => subscribe('app:openFiles', cb),
  onUpdate: (cb) => subscribe('event:update', cb),
  onWindowState: (cb) => subscribe('window:state', cb)
});
