import { fetchJson } from './http.js';

// ListenBrainz Labs maps artist + track names to streaming ids from MusicBrainz and listening data.
// It needs no key; every id it returns is still checked against the platform before use.
const SERVICES = {
  spotify: ['spotify-id-from-metadata', 'spotify_track_ids'],
  apple: ['apple-music-id-from-metadata', 'apple_music_track_ids'],
  soundcloud: ['soundcloud-id-from-metadata', 'soundcloud_track_ids']
};

// It is a lab service that is sometimes down: after a timeout it is skipped for a while instead of waited for again.
const TIMEOUT = 3000;
const PAUSE = 5 * 60_000;
let pausedUntil = 0;

async function lookup(service, artist, title) {
  const [endpoint, key] = SERVICES[service];
  const params = new URLSearchParams({ artist_name: artist, release_name: '', track_name: title });
  if (Date.now() < pausedUntil) return [];
  const data = await fetchJson(`https://labs.api.listenbrainz.org/${endpoint}/json?${params}`, { retry: true, timeout: TIMEOUT }).catch(error => {
    if (error.name === 'AbortError') pausedUntil = Date.now() + PAUSE;
    throw error;
  });
  return data?.[0]?.[key] || [];
}

export async function listenbrainzIds(service, song) {
  if (!song.title || !song.artist) return [];
  const ids = await lookup(service, song.artist, song.title);
  const primary = song.artist.split(/,|&| feat\.? | ft\.? /i)[0].trim();
  if (!ids.length && primary && primary !== song.artist) ids.push(...await lookup(service, primary, song.title));
  return [...new Set(ids.map(String))].slice(0, 5);
}
