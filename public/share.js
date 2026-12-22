// The first http(s) link in what another app shared. Android puts it in `text`
// ("Listen to Divane by Yaşar https://open.spotify.com/…"), others in `url`.
export function sharedLink(params) {
  for (const key of ['url', 'text', 'title']) {
    const match = (params.get(key) || '').match(/https?:\/\/[^\s<>"]+/);
    if (match) return withoutTracking(match[0]);
  }
  return null;
}

// What someone typed or pasted into the link field: a link, a link inside a sentence, or a link without https://.
export function typedLink(value) {
  const text = String(value || '').trim();
  const link = sharedLink(new URLSearchParams({ text }));
  if (link) return link;
  return /^[\w-]+(\.[\w-]+)+\/\S+$/.test(text) ? withoutTracking(`https://${text}`) : null;
}

// The song inside a TuneBridge link (https://<site>/s?url=… or tunebridge://share?url=…), else null.
// Pasting a friend's TuneBridge link works like pasting the song's own link.
export function bridgeLink(value, site) {
  let url;
  try { url = new URL(value); } catch { return null; }
  const ours = url.protocol === 'tunebridge:' || (/^https?:$/.test(url.protocol) && url.host === new URL(site).host && ['/s', '/share'].includes(url.pathname));
  return ours ? sharedLink(url.searchParams) : null;
}

// Share links carry per-sender tracking ("si" on Spotify and YouTube); the shared page should not pass it on.
const TRACKING = /^(si|feature|igsh|fbclid|gclid|utm_.+|ref|referral|app|ls|at|ct)$/i;

export function withoutTracking(link) {
  try {
    const url = new URL(link);
    for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
    return url.href;
  } catch { return link; }
}
