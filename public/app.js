import { LANGUAGES, STRINGS } from './i18n.js';
import { LANGUAGE_KEY, initialLanguage } from './language.js';
import { sharedLink, typedLink, bridgeLink } from './share.js';

const form = document.querySelector('#link-form');
const input = document.querySelector('#music-url');
const errorBox = document.querySelector('#form-error');
const result = document.querySelector('#result');
const loading = document.querySelector('#loading');
const hero = document.querySelector('#hero');
// In the mobile app the page runs locally, so the API and the shared links point at the public site.
const CONFIG = window.TUNEBRIDGE || {};
const API_BASE = (CONFIG.apiBase || '').replace(/\/$/, '');
const PUBLIC_BASE = (CONFIG.publicBase || location.origin).replace(/\/$/, '');
const PREFERRED_KEY = 'tunebridge-preferred-platform';
const HISTORY_ENABLED_KEY = 'tunebridge-history-enabled';
const HISTORY_KEY = 'tunebridge-history';
const HISTORY_LIMIT = 12;
const installButton = document.querySelector('#install-button');
const rememberChoice = document.querySelector('#remember-choice');
const autoOpen = document.querySelector('#auto-open');
// Native share sheet, clipboard and haptics inside the mobile app; web views do not all offer the browser versions.
const native = (CONFIG.app && window.Capacitor?.Plugins) || {};
const REQUEST_TIMEOUT = 40_000;

let language = 'en';
let lastResult = null;
let lastError = null;
let autoOpenTimer = null;
let installPrompt = null;

// Everything below is optional per-visitor convenience: private mode can refuse storage.
const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* keep going without it */ } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* keep going without it */ } }
};

const t = key => STRINGS[language][key];

function applyLanguage(next) {
  language = LANGUAGES.includes(next) ? next : 'en';
  document.documentElement.lang = language;
  document.querySelector('meta[name="description"]').content = t('metaDescription');
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  // Only our own dictionary strings are written as HTML.
  for (const element of document.querySelectorAll('[data-i18n-html]')) element.innerHTML = t(element.dataset.i18nHtml);
  for (const element of document.querySelectorAll('[data-i18n-aria]')) element.setAttribute('aria-label', t(element.dataset.i18nAria));
  for (const button of document.querySelectorAll('[data-lang]')) button.setAttribute('aria-pressed', String(button.dataset.lang === language));
  if (lastResult) render(lastResult.data, lastResult.shareUrl);
  else document.title = t('pageTitle');
  renderHistory();
  if (lastError) showError(lastError);
}

const errorMessage = error => STRINGS[language].errors[error.code] || t('genericError');

function showError(error) {
  lastError = error;
  errorBox.textContent = typeof error === 'string' ? t(error) : errorMessage(error);
  errorBox.hidden = false;
}
function hideError() { lastError = null; errorBox.hidden = true; errorBox.textContent = ''; }

// One screen at a time: the link form, the search in progress, or the song.
function show(view) {
  document.body.dataset.view = view;
  hero.hidden = view !== 'home';
  loading.hidden = view !== 'loading';
  result.hidden = view !== 'result';
}

const results = new Map();
let latestRequest = 0;

async function fetchSong(sourceUrl) {
  if (results.has(sourceUrl)) return results.get(sourceUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    const country = navigator.language.match(/[-_]([A-Za-z]{2})$/)?.[1]?.toLowerCase() || 'us';
    const response = await fetch(`${API_BASE}/api/resolve?url=${encodeURIComponent(sourceUrl)}&country=${country}`, { signal: controller.signal });
    // A gateway error page is not JSON; it means the server ran out of time.
    const data = await response.json().catch(() => ({ code: response.status === 504 ? 'timeout' : 'server_error' }));
    if (!response.ok || !data.song) throw Object.assign(new Error(data.error || ''), { code: data.code || 'resolve_failed' });
    results.set(sourceUrl, data);
    return data;
  } catch (error) {
    if (error.code && typeof error.code === 'string') throw error;
    throw Object.assign(new Error(error.message), { code: controller.signal.aborted ? 'timeout' : 'network' });
  } finally { clearTimeout(timer); }
}

// `address` is 'push' for a new search and 'keep' when the address bar already names the song.
// `received` is true when the visitor opened a link someone sent: listening comes before sharing.
async function loadSong(sourceUrl, { address = 'push', received = false } = {}) {
  const request = ++latestRequest;
  cancelAutoOpen();
  hideError();
  input.value = sourceUrl;
  document.querySelector('#loading-text').textContent = t('submitting');
  const slow = setTimeout(() => { document.querySelector('#loading-text').textContent = t('submittingSlow'); }, 6000);
  show('loading');
  window.scrollTo(0, 0);
  try {
    const data = await fetchSong(sourceUrl);
    if (request !== latestRequest) return false;
    const sharePath = `/s?url=${encodeURIComponent(sourceUrl)}`;
    if (address === 'push') history.pushState({}, '', sharePath);
    lastResult = { data, shareUrl: `${PUBLIC_BASE}${sharePath}` };
    const actions = document.querySelector('#share-actions');
    const listen = result.querySelector('.listen');
    if (received) listen.after(actions); else listen.before(actions);
    render(data, lastResult.shareUrl);
    remember(sourceUrl, data);
    show('result');
    document.querySelector('#song-title').focus({ preventScroll: true });
    native.Haptics?.notification({ type: 'SUCCESS' }).catch(() => {});
    return true;
  } catch (error) {
    if (request !== latestRequest) return false;
    lastResult = null;
    show('home');
    showError({ code: error.code });
    return false;
  } finally { clearTimeout(slow); }
}

function goHome() {
  latestRequest++;
  cancelAutoOpen();
  lastResult = null;
  hideError();
  input.value = '';
  document.title = t('pageTitle');
  show('home');
  window.scrollTo(0, 0);
}

async function copyText(text) {
  if (native.Clipboard) await native.Clipboard.write({ string: text });
  else await navigator.clipboard.writeText(text);
}

function coverImage(src, alt = '') {
  const img = document.createElement('img');
  img.alt = alt;
  img.addEventListener('error', () => { img.src = '/icons/app.svg'; img.className = 'placeholder'; }, { once: true });
  img.src = src || '/icons/app.svg';
  if (!src) img.className = 'placeholder';
  return img;
}

function render(data, shareUrl) {
  const { song } = data;
  const isAlbum = data.kind === 'album';
  document.title = `${song.title} — TuneBridge`;
  document.querySelector('#song-title').textContent = song.title;
  document.querySelector('#song-artist').textContent = song.artist || t('unknownArtist');
  // An album shows "Album · 14 songs · 2001"; a song shows its album and duration.
  const seconds = !isAlbum && song.duration ? Math.round(song.duration / 1000) : 0;
  const length = seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : '';
  const details = isAlbum ? [t('albumLabel'), song.trackCount ? t('trackCount')(song.trackCount) : '', song.year] : [song.album, length];
  document.querySelector('#song-details').textContent = details.filter(Boolean).join(' · ');
  document.querySelector('#artwork').replaceChildren(coverImage(song.artwork, song.artwork ? t('artworkAlt')(song.title) : ''));
  document.querySelector('#backdrop').replaceChildren(...(song.artwork ? [coverImage(song.artwork)] : []));

  const copyButton = document.querySelector('#copy-button');
  const manualLink = document.querySelector('#share-url');
  const copyError = document.querySelector('#copy-error');
  manualLink.value = shareUrl;
  manualLink.hidden = copyError.hidden = true;
  copyButton.textContent = t('copy');
  copyButton.onclick = async () => {
    try {
      await copyText(shareUrl);
      native.Haptics?.impact({ style: 'LIGHT' }).catch(() => {});
      copyButton.textContent = t('copied');
      setTimeout(() => { copyButton.textContent = t('copy'); }, 2200);
    } catch {
      copyError.textContent = t('copyFailed');
      manualLink.hidden = copyError.hidden = false;
      manualLink.select();
    }
  };
  const shareButton = document.querySelector('#native-share-button');
  const payload = { title: song.title, text: [song.title, song.artist].filter(Boolean).join(' — '), url: shareUrl };
  shareButton.hidden = !native.Share && !navigator.share;
  copyButton.classList.toggle('primary', shareButton.hidden);
  // Closing the share sheet rejects too; that is not an error.
  shareButton.onclick = () => (native.Share ? native.Share.share(payload) : navigator.share(payload)).catch(() => {});

  // The visitor's remembered app comes first, then exact links, then closest matches, then searches.
  const preferred = storage.get(PREFERRED_KEY);
  const kind = platform => platform.match || (platform.exact ? 'exact' : 'search');
  const isPreferred = platform => platform.id === preferred && platform.exact;
  const rank = platform => (isPreferred(platform) ? 0 : { exact: 1, close: 2, search: 3 }[kind(platform)]);
  const sorted = [...data.platforms].sort((a, b) => rank(a) - rank(b));
  document.querySelector('#platform-list').replaceChildren(...sorted.map(platform => platformRow(platform, kind(platform), isPreferred(platform))));
  document.querySelector('#close-note').hidden = !sorted.some(platform => kind(platform) === 'close');
}

function platformRow(platform, kind, isPreferred) {
  const item = document.createElement('a');
  item.className = `platform platform-${kind}`;
  item.classList.toggle('platform-preferred', isPreferred);
  item.href = platform.url;
  // In the mobile app a same-window link lets the phone hand it to Spotify, YouTube and the rest.
  if (!CONFIG.app) {
    item.target = '_blank';
    item.rel = 'noopener noreferrer';
  }
  // With "Remember my app" on, the tapped platform becomes the default for shared links.
  item.addEventListener('click', () => {
    cancelAutoOpen();
    if (rememberChoice.checked) storage.set(PREFERRED_KEY, platform.id);
  });
  const mark = document.createElement('span');
  mark.className = 'platform-mark';
  mark.style.background = platform.color;
  const logo = document.createElement('img');
  logo.src = platform.icon;
  logo.alt = '';
  mark.append(logo);
  const details = document.createElement('span');
  details.className = 'platform-details';
  const name = document.createElement('span');
  name.className = 'platform-name';
  name.textContent = platform.name;
  details.append(name);
  // A closest match names what it found, so the listener can tell whether it is the right song.
  const closeName = [platform.matchTitle, platform.matchArtist].filter(Boolean).join(' — ');
  const status = { exact: isPreferred ? t('preferred') : '', close: [t('closeMatch'), closeName].filter(Boolean).join(': '), search: t('searchPlatform') }[kind];
  if (status) {
    const state = document.createElement('span');
    state.className = 'platform-state';
    state.textContent = status;
    details.append(state);
  }
  const action = document.createElement('span');
  action.className = 'platform-action';
  action.textContent = t(kind === 'search' ? 'searchAction' : 'open');
  item.append(mark, details, action);
  return item;
}

for (const button of document.querySelectorAll('[data-lang]')) button.addEventListener('click', () => { storage.set(LANGUAGE_KEY, button.dataset.lang); applyLanguage(button.dataset.lang); });

// A shared link opens straight in the visitor's remembered app, with a moment to change their mind.
function startAutoOpen(data) {
  const preferred = storage.get(PREFERRED_KEY);
  const platform = data.platforms.find(candidate => candidate.id === preferred && candidate.exact);
  if (!platform) return;
  const text = document.querySelector('#auto-open-text');
  text.textContent = t('autoOpening')(platform.name);
  autoOpen.hidden = false;
  clearTimeout(autoOpenTimer);
  autoOpenTimer = setTimeout(() => { autoOpen.hidden = true; location.href = platform.url; }, 1800);
}

function cancelAutoOpen() { clearTimeout(autoOpenTimer); autoOpen.hidden = true; }
document.querySelector('#auto-open-cancel').addEventListener('click', cancelAutoOpen);
rememberChoice.checked = Boolean(storage.get(PREFERRED_KEY));
rememberChoice.addEventListener('change', () => { if (!rememberChoice.checked) storage.remove(PREFERRED_KEY); });

// "Add to home screen": Chrome offers it through beforeinstallprompt; the installed app then shows up in the Share menu.
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
installButton.addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => {});
  installPrompt = null;
  installButton.hidden = true;
});
window.addEventListener('appinstalled', () => { installButton.hidden = true; });
if ('serviceWorker' in navigator && !CONFIG.app) navigator.serviceWorker.register('/sw.js').catch(() => {});

// "New song": back to an empty link field, ready for the next paste.
document.querySelector('#new-search-button').addEventListener('click', () => { goHome(); history.pushState({}, '', '/'); });

// The phone's back gesture and the browser's Back button move between the form and the songs looked up.
window.addEventListener('popstate', () => {
  const link = new URLSearchParams(location.search).get('url');
  if (link) loadSong(link, { address: 'keep' }); else goHome();
});

// Search history is opt-in and stays in this browser. Deleting everything (or switching saving off,
// which deletes the list) asks first; "Select" deletes chosen entries only.
const historyEnabled = document.querySelector('#history-enabled');
const historyList = document.querySelector('#history-list');
const historyActions = document.querySelector('#history-actions');
const historySelect = document.querySelector('#history-select');
const historyDeleteSelected = document.querySelector('#history-delete-selected');
const historyDeleteAll = document.querySelector('#history-delete-all');
const historyDone = document.querySelector('#history-done');
let selecting = false;
const selected = new Set();

function savedHistory() {
  try { return JSON.parse(storage.get(HISTORY_KEY) || '[]').filter(entry => entry?.url && entry?.title); } catch { return []; }
}
const saveHistory = entries => (entries.length ? storage.set(HISTORY_KEY, JSON.stringify(entries)) : storage.remove(HISTORY_KEY));

function remember(sourceUrl, data) {
  if (storage.get(HISTORY_ENABLED_KEY) !== '1') return;
  const entry = { url: sourceUrl, title: data.song.title, artist: data.song.artist || '', artwork: data.song.artwork || '', kind: data.kind || 'track', at: Date.now() };
  saveHistory([entry, ...savedHistory().filter(item => item.url !== sourceUrl)].slice(0, HISTORY_LIMIT));
  renderHistory();
}

function renderHistory() {
  const enabled = storage.get(HISTORY_ENABLED_KEY) === '1';
  historyEnabled.checked = enabled;
  const entries = enabled ? savedHistory() : [];
  if (!entries.length) { selecting = false; selected.clear(); }
  for (const url of [...selected]) if (!entries.some(entry => entry.url === url)) selected.delete(url);
  historyList.hidden = !enabled;
  historyList.classList.toggle('selecting', selecting);
  historyActions.hidden = !entries.length;
  historySelect.hidden = selecting;
  historyDone.hidden = historyDeleteAll.hidden = historyDeleteSelected.hidden = !selecting;
  historyDeleteSelected.disabled = !selected.size;
  historyDeleteSelected.textContent = t('historyDeleteSelected')(selected.size);
  historyList.replaceChildren();
  if (enabled && !entries.length) {
    const empty = document.createElement('li');
    empty.className = 'history-empty';
    empty.textContent = t('historyEmpty');
    historyList.append(empty);
  }
  for (const entry of entries) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'history-item';
    if (selecting) {
      button.setAttribute('role', 'checkbox');
      button.setAttribute('aria-checked', String(selected.has(entry.url)));
      const tick = document.createElement('span');
      tick.className = 'history-tick';
      tick.textContent = selected.has(entry.url) ? '✓' : '';
      button.append(tick);
    }
    const art = document.createElement('span');
    art.className = 'history-art';
    art.append(coverImage(entry.artwork));
    const text = document.createElement('span');
    text.className = 'history-text';
    const title = document.createElement('b');
    title.textContent = entry.title;
    const artist = document.createElement('small');
    artist.textContent = [entry.kind === 'album' ? t('albumLabel') : '', entry.artist].filter(Boolean).join(' · ');
    text.append(title, artist);
    button.append(art, text);
    button.addEventListener('click', () => {
      if (!selecting) { loadSong(entry.url); return; }
      if (selected.has(entry.url)) selected.delete(entry.url); else selected.add(entry.url);
      renderHistory();
    });
    item.append(button);
    historyList.append(item);
  }
}

historyEnabled.addEventListener('change', () => {
  if (historyEnabled.checked) storage.set(HISTORY_ENABLED_KEY, '1');
  else if (!savedHistory().length || confirm(t('historyConfirmOff'))) { storage.remove(HISTORY_ENABLED_KEY); storage.remove(HISTORY_KEY); }
  renderHistory();
});
historySelect.addEventListener('click', () => { selecting = true; renderHistory(); });
historyDone.addEventListener('click', () => { selecting = false; selected.clear(); renderHistory(); });
historyDeleteSelected.addEventListener('click', () => {
  saveHistory(savedHistory().filter(entry => !selected.has(entry.url)));
  selected.clear();
  renderHistory();
});
historyDeleteAll.addEventListener('click', () => {
  if (!confirm(t('historyConfirmAll'))) return;
  storage.remove(HISTORY_KEY);
  renderHistory();
});

// The song a pasted, typed or opened link stands for; a TuneBridge link stands for the song inside it.
const songLink = value => { const link = typedLink(value); return link && (bridgeLink(link, PUBLIC_BASE) || link); };

// For a link someone sent in WhatsApp and the like: copy it, open TuneBridge, one tap.
const pasteButton = document.querySelector('#paste-button');
pasteButton.hidden = !native.Clipboard && !navigator.clipboard?.readText;
pasteButton.addEventListener('click', async () => {
  let text;
  try { text = native.Clipboard ? (await native.Clipboard.read()).value : await navigator.clipboard.readText(); }
  catch { input.focus(); return; }
  const link = songLink(text);
  if (link) loadSong(link); else showError('shareNoLink');
});

// Runs after every declaration above: applying the language also draws the history list.
if (CONFIG.app) document.querySelector('#step-one').dataset.i18n = 'step1App';
applyLanguage(initialLanguage(LANGUAGES, storage.get(LANGUAGE_KEY), navigator.languages));
form.addEventListener('submit', event => {
  event.preventDefault();
  input.blur();
  const link = songLink(input.value);
  if (link) loadSong(link); else showError({ code: 'invalid_url' });
});

const openReceived = (link, address) => loadSong(link, { address, received: true }).then(loaded => { if (loaded) startAutoOpen(lastResult.data); });

// Mobile app: tunebridge://share?url=… (Shortcuts) builds a link to send; https://<site>/s?url=… (a TuneBridge
// link tapped on the phone) is a song someone sent.
if (native.App) {
  let opened = null;
  const openAppUrl = value => {
    const link = bridgeLink(value, PUBLIC_BASE);
    // A cold start reports the same address twice: as the launch URL and as an event.
    if (!link || (opened?.value === value && Date.now() - opened.at < 3000)) return;
    opened = { value, at: Date.now() };
    if (value.startsWith('tunebridge:') || new URL(value).pathname === '/share') loadSong(link); else openReceived(link, 'push');
  };
  native.App.addListener('appUrlOpen', event => openAppUrl(event.url));
  native.App.getLaunchUrl().then(launch => launch?.url && openAppUrl(launch.url)).catch(() => {});
}

const params = new URLSearchParams(location.search);
// /share on the website; ?share=1 inside the mobile app, which serves only its own files.
if (location.pathname === '/share' || params.has('share')) {
  // Opened from the phone's Share menu: this is the sender, so build the share page instead of auto-opening.
  const shared = sharedLink(params);
  const link = shared && (bridgeLink(shared, PUBLIC_BASE) || shared);
  history.replaceState({}, '', link ? `/s?url=${encodeURIComponent(link)}` : '/');
  if (link) loadSong(link, { address: 'keep' }); else showError('shareNoLink');
} else if (params.get('url')) openReceived(params.get('url'), 'keep');
