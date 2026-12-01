import { API, D, api, averageColor, emit, fmtTime, h, haptic, media, mediaPosMs, phoneMediaArt, phoneMediaControl, setMediaState, t, toast, tp } from '../main.js';
import { W } from '../registry.js';
import { lyricAt, parseLrc } from './lyrics.js';

// Spotify's own player icons (16 × 16)
const PATHS = {
  prev: 'M3.3 1a.7.7 0 0 1 .7.7v5.15l9.95-5.744a.7.7 0 0 1 1.05.606v12.575a.7.7 0 0 1-1.05.607L4 9.149V14.3a.7.7 0 0 1-.7.7H1.7a.7.7 0 0 1-.7-.7V1.7a.7.7 0 0 1 .7-.7h1.6z',
  next: 'M12.7 1a.7.7 0 0 0-.7.7v5.15L2.05 1.107A.7.7 0 0 0 1 1.712v12.575a.7.7 0 0 0 1.05.607L12 9.149V14.3a.7.7 0 0 0 .7.7h1.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-1.6z',
  play: 'M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z',
  pause: 'M2.7 1a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7H2.7zm8 0a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-2.6z',
  save: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8zm11.75 0a.75.75 0 0 1-.75.75H8.75V11a.75.75 0 0 1-1.5 0V8.75H5a.75.75 0 0 1 0-1.5h2.25V5a.75.75 0 0 1 1.5 0v2.25H11a.75.75 0 0 1 .75.75z',
  saved: 'M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8zm11.748-1.97a.75.75 0 0 0-1.06-1.06l-4.47 4.47-1.405-1.406a.75.75 0 1 0-1.061 1.06l2.466 2.467 5.53-5.53z',
  vol: 'M9.741.85a.75.75 0 0 1 .375.65v13a.75.75 0 0 1-1.125.65l-6.925-4a3.642 3.642 0 0 1-1.33-4.967 3.639 3.639 0 0 1 1.33-1.332l6.925-4a.75.75 0 0 1 .75 0zm-6.924 5.3a2.139 2.139 0 0 0 0 3.7l5.8 3.35V2.8l-5.8 3.35zm8.683 4.29V5.56a2.75 2.75 0 0 1 0 4.88zM11.5 13.614a5.752 5.752 0 0 0 0-11.228v1.55a4.252 4.252 0 0 1 0 8.127v1.55z',
  dj: 'M8 0l1.6 4.9L14.5 6.5 9.6 8.1 8 13 6.4 8.1 1.5 6.5l4.9-1.6zM13 10.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
};
const svg = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
const logo = (inner) => `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
const NOTE = 'M15.5 6v8.3a2.6 2.3 0 1 1-1.4-2V8.4l-4.2.9v6.2a2.6 2.3 0 1 1-1.4-2V7.8z';
// The source's logo in the corner: its own colours, drawn here (simplified), one per place the sound can come from
const LOGOS = {
  spotify: logo('<path fill="#1ed760" d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/>'),
  youtube: logo('<rect x="1" y="4.5" width="22" height="15" rx="4.5" fill="#f00"/><path fill="#fff" d="M9.8 8.8l5.6 3.2-5.6 3.2z"/>'),
  ytmusic: logo('<circle cx="12" cy="12" r="11.5" fill="#f00"/><circle cx="12" cy="12" r="6.3" fill="none" stroke="#fff" stroke-width="1.5"/><path fill="#fff" d="M10.2 9.2l4.7 2.8-4.7 2.8z"/>'),
  twitch: logo('<path fill="#9146ff" d="M3 1h19v13l-5 5h-4l-3 3H8v-3H3z"/><path fill="#fff" d="M11 6h2v6h-2zM16 6h2v6h-2z"/>'),
  soundcloud: logo('<g fill="#f50"><path d="M11 6.5v11h9a3.3 3.3 0 0 0 .3-6.6A5.2 5.2 0 0 0 11 6.5z"/><rect x="8.4" y="8" width="1.4" height="9.5" rx=".7"/><rect x="5.8" y="9.6" width="1.4" height="7.9" rx=".7"/><rect x="3.2" y="11.2" width="1.4" height="6.3" rx=".7"/><rect x=".8" y="12.8" width="1.4" height="4.7" rx=".7"/></g>'),
  apple: logo(`<rect width="24" height="24" rx="5.5" fill="#fa243c"/><path fill="#fff" d="${NOTE}"/>`),
  generic: logo(`<circle cx="12" cy="12" r="11.5" fill="#fff" fill-opacity=".92"/><path fill="#333" d="${NOTE}"/>`),
};
// Which logo for the player the computer reports (the app's friendly name, see MediaAppName). A browser never says which
// site plays, so it gets the generic one unless the widget's "Source logo" option names it.
function sourceOf(m, choice) {
  if (choice && choice !== 'auto') return choice;
  const app = String(m?.app || '').toLowerCase();
  if (app.includes('spotify')) return 'spotify';
  if (app.includes('youtube music')) return 'ytmusic';
  if (app.includes('youtube')) return 'youtube';
  if (app.includes('twitch')) return 'twitch';
  if (app.includes('soundcloud')) return 'soundcloud';
  if (app.includes('apple')) return 'apple';
  return 'generic';
}

function button(cls, label, path) {
  const b = h('button', 'sp-btn ' + cls);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.innerHTML = svg(path);
  return b;
}

// What plays on the computer (Spotify, YouTube, Twitch, Apple Music, SoundCloud, any player), on its cover's colour: the
// computer's media session gives the track, the cover, the position and the buttons; the source's logo sits in the
// corner. Only for Spotify, the connection of the desktop settings saves the song and starts the DJ. Large
// enough, it shows the lyrics too, when "lookup" is on (the agent asks LRCLIB, as for Synced lyrics).
W.spotify = {
  needs: ['state', 'fast', 'media'],
  create(box, { o, page, w }) {
    const art = h('img', 'sp-img'), ph = h('div', 'sp-ph', '♪');
    art.alt = '';
    const title = h('div', 'sp-title', t('w.nothingPlaying')), artist = h('div', 'sp-artist');
    const logoEl = h('div', 'sp-logo');
    const fill = h('div', 'sp-fill'), bar = h('div', 'sp-bar', fill), pos = h('span', null, '0:00'), dur = h('span', null, '0:00');
    const prev = button('prev', 'Previous', PATHS.prev), play = button('play', 'Play/Pause', PATHS.play), next = button('next', 'Next', PATHS.next);
    const save = button('save', tp('Save to library'), PATHS.save), dj = button('dj', 'Spotify DJ', PATHS.dj), volBtn = button('vol', 'Volume', PATHS.vol);
    const range = h('input', 'sp-range'), volVal = h('span', 'sp-vol-val');
    Object.assign(range, { type: 'range', min: 0, max: 100, step: 1 });
    const volPop = h('div', 'sp-pop', range, volVal);
    volPop.hidden = true;
    const lyrics = h('div', 'sp-lyrics');
    const lineFill = h('div', 'sp-line-fill');
    volVal.onclick = () => closePop();
    // the cover takes the widget; the buttons show over it on a tap and leave again on their own
    const root = h('div', 'sp' + (o.lookup ? ' ly-on' : ''),
      h('div', 'sp-art', ph, art), h('div', 'sp-info', title, artist), logoEl, lyrics, h('div', 'sp-line', lineFill),
      h('div', 'sp-ctl', h('div', 'sp-main', prev, play, next), h('div', 'sp-more', save, dj, volBtn),
        h('div', 'sp-time', bar, h('div', 'sp-times', pos, dur)), volPop));
    const margin = o.fill ? 0 : o.margin != null && Number.isFinite(+o.margin) ? Math.max(0, Math.min(40, +o.margin)) : null;
    if (margin !== null) root.style.setProperty('--sp-m', margin + 'px');
    box.append(root);

    let artId = -1, savedKey = '', scrubMs = null, volTimer = 0, popTimer = 0, hideTimer = 0;
    const showControls = (on) => {
      clearTimeout(hideTimer);
      root.classList.toggle('ctl-on', on);
      if (on) hideTimer = setTimeout(() => showControls(!volPop.hidden || scrubMs !== null), 5000);
      else closePop();
    };
    root.addEventListener('click', (e) => {
      const open = root.classList.contains('ctl-on');
      if (!open && e.target.closest('.sp-lyrics')) return;
      if (!open) { haptic(); showControls(true); return; }
      showControls(!!e.target.closest('.sp-btn, .sp-bar, .sp-pop'));
    });
    const trackKey = () => (media ? [media.app, media.title, media.artist, media.durMs].join('\n') : '');
    art.addEventListener('load', () => { art.classList.add('on'); root.style.setProperty('--sp-c', averageColor(art) || ''); });
    art.addEventListener('error', () => { art.classList.remove('on'); root.style.removeProperty('--sp-c'); });

    const control = async (action) => {
      haptic();
      if (!media) return;
      if (action === 'playpause') { media.posMs = mediaPosMs(media); media.playing = !media.playing; media.at = performance.now(); paint(); }
      if (media.phone) { phoneMediaControl(action); return; }
      try { const res = await api('/media/' + action, 'POST'); if (res && typeof res === 'object' && 'media' in res) setMediaState(res.media); emit('tick'); } catch (_) {}
    };
    prev.onclick = () => control('prev');
    play.onclick = () => control('playpause');
    next.onclick = () => control('next');
    const spotify = async (action, done) => {
      haptic();
      try {
        const res = await api('/controls/spotify/action/' + action, 'POST', 20000);
        if (!res?.ok) throw new Error(res?.error);
        done?.();
      } catch (err) { toast(err.message || tp('Integration is unavailable'), 'err'); }
    };
    save.onclick = () => spotify('favorite', () => { savedKey = trackKey(); paint(); });
    dj.onclick = () => spotify('dj');

    const closePop = () => { volPop.hidden = true; root.classList.remove('vol-open'); };
    const keepPop = () => { clearTimeout(popTimer); popTimer = setTimeout(closePop, 4000); };
    volBtn.onclick = () => { haptic(); volPop.hidden = !volPop.hidden; root.classList.toggle('vol-open', !volPop.hidden); paintVolume(); keepPop(); };
    range.addEventListener('input', () => {
      keepPop();
      showControls(true);
      volVal.textContent = range.value;
      range.style.setProperty('--p', range.value + '%');
      clearTimeout(volTimer);
      const level = range.value;
      volTimer = setTimeout(() => api('/volume?level=' + level, 'POST').then((a) => { if (a && D.state) D.state.audio = a; }).catch(() => {}), 120);
    });
    const paintVolume = () => {
      const a = D.state?.audio;
      volBtn.disabled = !a || a.canControl === false || !!media?.phone;
      if (volBtn.disabled) closePop();
      if (a && document.activeElement !== range) { range.value = a.volume; volVal.textContent = a.volume; range.style.setProperty('--p', a.volume + '%'); }
    };

    const msAt = (x) => { const r = bar.getBoundingClientRect(); return Math.round(Math.min(1, Math.max(0, (x - r.left) / r.width)) * media.durMs); };
    const canSeek = () => !!(media && media.durMs > 0 && media.canSeek);
    bar.addEventListener('pointerdown', (e) => {
      if (!canSeek()) return;
      scrubMs = msAt(e.clientX);
      try { bar.setPointerCapture(e.pointerId); } catch (_) {}
      paintTime();
    });
    bar.addEventListener('pointermove', (e) => { if (scrubMs !== null) { scrubMs = msAt(e.clientX); paintTime(); } });
    bar.addEventListener('pointerup', () => {
      if (scrubMs === null || !canSeek()) { scrubMs = null; return; }
      const ms = scrubMs;
      scrubMs = null;
      haptic();
      media.posMs = ms; media.at = performance.now(); media.hold = performance.now() + 2500;
      if (media.phone) phoneMediaControl('seek', ms); else api('/media/seek?ms=' + ms, 'POST').catch(() => {});
      followLyrics(true);
    });
    bar.addEventListener('pointercancel', () => { scrubMs = null; });

    const paintTime = () => {
      const m = media;
      const ms = scrubMs ?? (m ? mediaPosMs(m) : 0);
      fill.style.width = lineFill.style.width = m?.durMs > 0 ? (ms / m.durMs) * 100 + '%' : '0';
      pos.textContent = fmtTime(ms);
      dur.textContent = fmtTime(m?.durMs || 0);
    };

    const wq = 'widget=' + encodeURIComponent(`${page.id}/${w.id}`);
    let lyTrack = '', lines = [], rows = [], shown = -2, lyGen = 0;
    const lyNote = (text) => { rows = []; lines = []; lyrics.replaceChildren(h('div', 'sp-ly-note', text)); };
    const loadLyrics = async (key) => {
      const gen = ++lyGen;
      lyNote(t('w.lyrics.loading'));
      let res;
      try { res = await api('/lyrics?' + wq, 'GET', 20000); } catch (_) { res = { status: 'error' }; }
      if (gen !== lyGen || key !== lyTrack) return;
      if (res?.status !== 'ok') { lyNote(t(res?.status === 'notfound' ? 'w.lyrics.notFound' : res?.status === 'off' ? 'w.lyrics.off' : 'w.lyrics.error')); return; }
      if (res.instrumental) { lyNote(t('w.lyrics.instrumental')); return; }
      lines = res.synced ? parseLrc(res.synced) : [];
      const texts = lines.length ? lines.map((l) => l.text) : String(res.plain || '').split(/\r?\n/);
      if (!texts.some((x) => x.trim())) { lyNote(t('w.lyrics.notFound')); return; }
      rows = texts.map((x) => h('div', 'sp-ly-line', x.trim() || '♪'));
      lyrics.replaceChildren(...rows);
      lyrics.classList.toggle('timed', lines.length > 0);
      shown = -2;
      followLyrics(true);
    };
    const followLyrics = (jump = false) => {
      if (!lines.length || !rows.length || !media) return;
      const at = lyricAt(lines, mediaPosMs(media));
      if (at === shown && !jump) return;
      shown = at;
      rows.forEach((r, i) => { r.classList.toggle('now', i === at); r.classList.toggle('past', i < at); });
      const el = rows[Math.max(0, at)];
      lyrics.scrollTo?.({ top: el.offsetTop - lyrics.clientHeight / 2 + el.offsetHeight / 2, behavior: jump ? 'auto' : 'smooth' });
    };
    lyrics.addEventListener('click', (e) => {
      const i = rows.indexOf(e.target.closest('.sp-ly-line'));
      if (i < 0 || !lines[i] || !canSeek() || media.phone) return;
      haptic();
      media.posMs = lines[i].ms; media.at = performance.now(); media.hold = performance.now() + 2500;
      api('/media/seek?ms=' + lines[i].ms, 'POST').catch(() => {});
      followLyrics(true);
    });

    const paint = () => {
      const m = media;
      root.classList.toggle('idle', !m);
      const src = sourceOf(m, o.source);
      root.classList.toggle('src-spotify', src === 'spotify');
      logoEl.hidden = src === 'none';
      if (logoEl.dataset.src !== src) { logoEl.dataset.src = src; logoEl.innerHTML = LOGOS[src] || ''; }
      root.classList.toggle('playing', !!m?.playing);
      play.innerHTML = svg(m?.playing ? PATHS.pause : PATHS.play);
      title.textContent = m ? m.title || tp('Unknown track') : t('w.nothingPlaying');
      artist.textContent = m ? [m.artist, m.album].filter(Boolean).join(' · ') : '';
      const saved = !!m && savedKey === trackKey();
      save.innerHTML = svg(saved ? PATHS.saved : PATHS.save);
      save.classList.toggle('on', saved);
      [prev, play, next].forEach((b) => { b.disabled = !m; });
      bar.classList.toggle('seekable', canSeek());
      paintTime();
      paintVolume();
      const id = m?.artId || 0;
      if (id !== artId) {
        artId = id;
        const src = id ? (m.phone ? phoneMediaArt(id) : `${API}/art?id=${id}`) : '';
        if (src) art.src = src; else { art.classList.remove('on'); root.style.removeProperty('--sp-c'); }
      }
      const key = o.lookup && m && !m.phone ? trackKey() : '';
      if (key !== lyTrack) { lyTrack = key; if (key) loadLyrics(key); else lyNote(t(o.lookup ? 'w.lyrics.idle' : 'w.lyrics.off')); }
    };
    paint();
    return {
      update(kind) {
        if (kind === 'fast') { if (media) { paintTime(); followLyrics(); } return; }
        paint();
      },
      destroy() { clearTimeout(volTimer); clearTimeout(popTimer); clearTimeout(hideTimer); },
    };
  },
};
