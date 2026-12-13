const DEFAULT_SETTINGS = {
  enabled: true,
  enableYoutube: true,
  enableFacebook: true,
  enableInstagram: true,
  enableX: true,
  enableThreads: true,
  filterFbAds: true,
  mediaMode: 'blur',
  density: 'expanded',
  theme: 'light',
  tabDisguise: true,
  bossMode: false
};

const elEnabled = document.getElementById('enabled');
const elYoutube = document.getElementById('enableYoutube');
const elFacebook = document.getElementById('enableFacebook');
const elInstagram = document.getElementById('enableInstagram');
const elX = document.getElementById('enableX');
const elThreads = document.getElementById('enableThreads');
const elFilterFbAds = document.getElementById('filterFbAds');
const elMediaMode = document.getElementById('mediaMode');
const elDensity = document.getElementById('density');
const elTheme = document.getElementById('theme');
const elTabDisguise = document.getElementById('tabDisguise');
const elBossBtn = document.getElementById('bossModeBtn');

let state = { ...DEFAULT_SETTINGS };

function render() {
  elEnabled.checked = Boolean(state.enabled);
  elYoutube.checked = state.enableYoutube !== false;
  elFacebook.checked = state.enableFacebook !== false;
  elInstagram.checked = state.enableInstagram !== false;
  elX.checked = state.enableX !== false;
  elThreads.checked = state.enableThreads !== false;
  elFilterFbAds.checked = state.filterFbAds !== false;
  elMediaMode.value = state.mediaMode || 'blur';
  elDensity.value = state.density || 'expanded';
  elTheme.value = state.theme || 'light';
  document.body.dataset.theme = state.theme || 'light';
  elTabDisguise.checked = Boolean(state.tabDisguise);
  elBossBtn.classList.toggle('is-active', Boolean(state.bossMode));
  elBossBtn.textContent = state.bossMode
    ? '關閉老闆鍵（返回原內容）'
    : '開啟老闆鍵（假收件匣畫面）';
}

chrome.storage.sync.get(DEFAULT_SETTINGS, (res) => {
  state = { ...DEFAULT_SETTINGS, ...res };
  render();
});

function update(patch) {
  state = { ...state, ...patch };
  chrome.storage.sync.set(patch);
  render();
}

elEnabled.addEventListener('change', () => update({ enabled: elEnabled.checked, bossMode: false }));
elYoutube.addEventListener('change', () => update({ enableYoutube: elYoutube.checked }));
elFacebook.addEventListener('change', () => update({ enableFacebook: elFacebook.checked }));
elInstagram.addEventListener('change', () => update({ enableInstagram: elInstagram.checked }));
elX.addEventListener('change', () => update({ enableX: elX.checked }));
elThreads.addEventListener('change', () => update({ enableThreads: elThreads.checked }));
elFilterFbAds.addEventListener('change', () => update({ filterFbAds: elFilterFbAds.checked }));
elMediaMode.addEventListener('change', () => update({ mediaMode: elMediaMode.value }));
elDensity.addEventListener('change', () => update({ density: elDensity.value }));
elTheme.addEventListener('change', () => update({ theme: elTheme.value }));
elTabDisguise.addEventListener('change', () => update({ tabDisguise: elTabDisguise.checked }));
elBossBtn.addEventListener('click', () => {
  const nextBoss = !state.bossMode;
  update({ enabled: true, bossMode: nextBoss });
});
