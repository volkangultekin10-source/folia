const { AppStore } = require('../core/store');
const { DownloadManager } = require('../core/downloader');
const { createApiServer, HOST, DEFAULT_PORT } = require('../core/api-server');
const { getToolsStatus } = require('../core/tools');

const store = new AppStore();
const manager = new DownloadManager(store);
const apiServer = createApiServer({
  manager,
  store,
  desktopApp: false,
  port: DEFAULT_PORT
});

apiServer.start().then(async (status) => {
  if (!status.listening) {
    console.log(`[Hızlıİndir] ${status.error}`);
    process.exit(0);
  }
  const tools = await getToolsStatus();
  console.log('===============================================');
  console.log(`  Hızlıİndir sunucusu çalışıyor!`);
  console.log(`  Panel   : http://${HOST}:${status.port}`);
  console.log(`  Klasör  : ${store.getSettings().downloadDir}`);
  console.log(`  yt-dlp  : ${tools.ytdlp.installed ? tools.ytdlp.version : 'BULUNAMADI'}`);
  console.log(`  ffmpeg  : ${tools.ffmpeg.installed ? tools.ffmpeg.version : 'BULUNAMADI'}`);
  console.log('===============================================');
});
