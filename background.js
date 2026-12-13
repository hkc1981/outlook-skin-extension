const DEFAULT_SETTINGS = {
  enabled: true,
  enableYoutube: true,
  enableFacebook: true,
  enableInstagram: true,
  enableX: true,
  enableThreads: true,
  filterFbAds: true,
  mediaMode: 'blur', // 'blur' | 'hide' | 'grayscale' | 'normal'
  density: 'expanded', // 'expanded' | 'compact'
  theme: 'light', // 'light' | 'dark'
  listWidth: 390,
  tabDisguise: true,
  bossMode: false
};

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  const merged = { ...DEFAULT_SETTINGS, ...existing };
  await chrome.storage.sync.set(merged);
});

chrome.commands.onCommand.addListener(async (command) => {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);

  if (command === 'toggle-outlook-mode') {
    const nextEnabled = !settings.enabled;
    await chrome.storage.sync.set({ enabled: nextEnabled, bossMode: false });
  } else if (command === 'boss-screen') {
    const nextBoss = !settings.bossMode;
    await chrome.storage.sync.set({
      enabled: true,
      bossMode: nextBoss
    });
  }
});
