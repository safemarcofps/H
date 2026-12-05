import { state, writeStorage } from './state.js';
import { THEME_PRESETS } from './themes.js';

const app = document.querySelector('#app');
const toast = document.querySelector('#toast');

const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  settings: '<path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"/><path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 1-2.4-2.4l.1-.1a1.7 1.7 0 0 1 2.4-2.4l.1.1a1.7 1.7 0 0 1 2.4 2.4Z"/><path d="m4.6 9-.1-.1A1.7 1.7 0 0 1 6.9 6.5l.1.1A1.7 1.7 0 0 1 4.6 9Z"/>',
  terminal: '<path d="m4 6 5 5-5 5M13 17h7"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  archive: '<path d="M4 7h16v13H4zM3 3h18v4H3zM9 11h6"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  bot: '<rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 3v4M8 12h.01M16 12h.01M9 16h6"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7 1.6 1.6 0 0 1 1-2.8h2a4 4 0 0 0 4-4c0-4.4-4-7.5-9-7.5Z"/><circle cx="7.5" cy="10.5" r=".8"/><circle cx="10" cy="6.8" r=".8"/><circle cx="14.5" cy="7" r=".8"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13Z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z"/>',
  account: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  external: '<path d="M14 3h7v7M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  sparkle: '<path d="m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3Z"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  activity: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 21h16"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 21h16"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14a4 4 0 0 0 8 0M9 9h.01M15 9h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 9a7 7 0 0 1 11.6-2L20 12M4 12l2.3 5a7 7 0 0 0 11.6-2"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
};

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function icon(name, size = 18) {
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.grid}</svg>`;
}

export function avatarUrl(user) {
  if (user?.avatar) return user.avatar;
  const index = Number(String(user?.id || '0').slice(-1)) % 6;
  return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
}

export function notify(message, error = false) {
  toast.textContent = message;
  toast.className = `toast visible${error ? ' error' : ''}`;
  clearTimeout(notify.timeout);
  notify.timeout = setTimeout(() => { toast.className = 'toast'; }, 3800);
}

export async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const hasContentType = Object.keys(headers).some(name => name.toLowerCase() === 'content-type');
  if (options.body !== undefined && !isFormData && !hasContentType) headers['Content-Type'] = 'application/json';
  if (options.method && options.method !== 'GET' && state.csrf) headers['X-CSRF-Token'] = state.csrf;
  let response;
  try {
    response = await fetch(url, { credentials: 'same-origin', ...options, headers });
  } catch {
    const error = new Error('The dashboard could not be reached. Check your connection and try again.');
    error.status = 0;
    throw error;
  }
  const body = response.headers.get('content-type')?.includes('application/json')
    ? await response.json().catch(() => null)
    : null;
  if (!response.ok) {
    if (response.status === 401 && state.user) window.dispatchEvent(new CustomEvent('dashboard:unauthorized'));
    const error = new Error(body?.error || `The request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return body;
}

export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement('textarea');
    field.value = value;
    field.className = 'visually-hidden';
    document.body.append(field);
    field.select();
    document.execCommand('copy');
    field.remove();
  }
  notify('Copied to clipboard.');
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString();
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

export function formatDuration(ms) {
  const seconds = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function pageHeading(title, description, eyebrow = 'Herox') {
  return `<div class="page-heading"><div><span class="eyebrow">${escapeHtml(eyebrow)}</span><h2>${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p></div></div>`;
}

export function statCard(label, value, note = '', iconName = 'activity') {
  return `<article class="stat-card"><div class="stat-top"><span class="stat-label">${escapeHtml(label)}</span><span class="stat-icon">${icon(iconName, 17)}</span></div><strong class="stat-value">${escapeHtml(value)}</strong><div class="stat-note">${escapeHtml(note)}</div></article>`;
}

export function emptyState(title, description = '', action = '') {
  return `<div class="empty-state"><span class="empty-icon">${icon('sparkle', 24)}</span><h3>${escapeHtml(title)}</h3>${description ? `<p>${escapeHtml(description)}</p>` : ''}${action}</div>`;
}

export function errorPanel(error) {
  return `<section class="panel error-panel"><span class="eyebrow">Something went wrong</span><h3>This page could not load</h3><p>${escapeHtml(error.message || error)}</p><button class="secondary-button" type="button" data-retry>${icon('refresh', 16)} Try again</button></section>`;
}

export function setBusy(button, busy, busyLabel = 'Working…') {
  if (!button) return;
  if (busy) {
    button.dataset.originalText = button.innerHTML;
    button.disabled = true;
    button.textContent = busyLabel;
  } else {
    button.disabled = false;
    if (button.dataset.originalText) button.innerHTML = button.dataset.originalText;
  }
}

export function navigate(page, replace = false) {
  const path = page === 'overview'
    ? '/'
    : page === 'commands'
      ? '/workspace/commands'
      : page === 'commandsReference'
        ? '/commands'
        : `/${page}`;
  history[replace ? 'replaceState' : 'pushState']({ page }, '', path);
  window.dispatchEvent(new CustomEvent('dashboard:navigate', { detail: { page } }));
}

export async function loadTheme() {
  try {
    const result = await api('/api/theme');
    state.theme = result.theme;
    state.presets = result.presets || Object.entries(THEME_PRESETS).map(([id, preset]) => ({ id, ...preset }));
    if (state.localPalette && !state.presets.some(preset => preset.id === state.localPalette)) {
      state.localPalette = '';
      writeStorage('herox_palette', '');
    }
    applyTheme();
  } catch (error) {
    console.warn('Could not load the dashboard theme:', error.message);
    state.presets = Object.entries(THEME_PRESETS).map(([id, preset]) => ({ id, ...preset }));
    applyTheme();
  }
}

function colorLuminance(color) {
  const match = /^#?([0-9a-f]{6})$/i.exec(color || '');
  if (!match) return 0;
  const channels = match[1].match(/.{2}/g).map(value => {
    const channel = Number.parseInt(value, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(first, second) {
  const a = colorLuminance(first);
  const b = colorLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function applyTheme() {
  const preset = state.presets.find(item => item.id === (state.localPalette || state.theme?.palette)) || state.presets[0];
  const palette = state.localPalette || state.theme?.palette || preset?.id || 'burgundy';
  document.documentElement.dataset.theme = palette;
  document.documentElement.style.removeProperty('--bg');
  document.documentElement.style.removeProperty('--accent');
  const customBackground = !state.localPalette && state.theme
    && state.theme.dashboardBackground?.toUpperCase() !== preset?.dashboardBackground?.toUpperCase();
  document.documentElement.dataset.customBackground = String(Boolean(customBackground));
  if (!state.localPalette && state.theme) {
    document.documentElement.style.setProperty('--bg', state.theme.dashboardBackground);
    document.documentElement.style.setProperty('--accent', state.theme.dashboardAccent);
  }
  const background = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
    || (!state.localPalette && state.theme ? state.theme.dashboardBackground : preset?.dashboardBackground)
    || '#561C24';
  document.documentElement.dataset.mode = colorLuminance(background) > 0.45 ? 'light' : 'dark';
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
    || preset?.dashboardAccent
    || '#E8D8C4';
  const darkInk = '#071116';
  const lightInk = '#FFFFFF';
  document.documentElement.style.setProperty(
    '--accent-ink',
    contrastRatio(darkInk, accent) >= contrastRatio(lightInk, accent) ? darkInk : lightInk,
  );
  const accentText = contrastRatio(accent, background) >= 4.5
    ? accent
    : contrastRatio('#FFFFFF', background) >= contrastRatio('#071116', background) ? '#FFFFFF' : '#071116';
  document.documentElement.style.setProperty('--accent-text', accentText);
  document.querySelectorAll('[data-color]').forEach(element => { element.style.backgroundColor = element.dataset.color; });
  document.querySelectorAll('[data-palette-choice]').forEach(button => {
    const active = button.dataset.paletteChoice === palette;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const label = state.presets.find(preset => preset.id === palette)?.name || palette;
  document.querySelectorAll('[data-palette-label]').forEach(element => { element.textContent = label; });
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
}

export function choosePalette(id) {
  if (!state.presets.some(preset => preset.id === id)) return;
  state.localPalette = id;
  writeStorage('herox_palette', id);
  applyTheme();
  notify(`${state.presets.find(preset => preset.id === id).name} palette applied to this browser.`);
}

export function themePicker() {
  const current = state.localPalette || state.theme?.palette || 'burgundy';
  const currentName = state.presets.find(preset => preset.id === current)?.name || current;
  return `<div class="theme-picker"><button class="icon-button" type="button" data-theme-toggle aria-expanded="false" aria-controls="theme-popover" title="Change palette">${icon('palette', 18)}<span class="visually-hidden">Change palette</span></button><div class="theme-popover" id="theme-popover" hidden><div class="popover-heading"><strong>Choose a palette</strong><span data-palette-label>${escapeHtml(currentName)}</span></div><div class="palette-grid">${state.presets.map(preset => `<button type="button" class="palette-choice${preset.id === current ? ' active' : ''}" data-palette-choice="${preset.id}" aria-pressed="${preset.id === current}"><span class="palette-swatches">${preset.colors.map(color => `<i data-color="${color}"></i>`).join('')}</span><span>${escapeHtml(preset.name)}</span></button>`).join('')}</div><button class="text-button" type="button" data-use-global-theme>Use server default</button></div></div>`;
}

export function bindThemePicker() {
  document.addEventListener('click', event => {
    const toggle = event.target.closest('[data-theme-toggle]');
    if (toggle) {
      const popover = document.querySelector('#theme-popover');
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      popover.hidden = !open;
      return;
    }
    const choice = event.target.closest('[data-palette-choice]');
    if (choice) {
      choosePalette(choice.dataset.paletteChoice);
      return;
    }
    if (event.target.closest('[data-use-global-theme]')) {
      state.localPalette = '';
      writeStorage('herox_palette', '');
      applyTheme();
      notify('Using the server default palette.');
      return;
    }
    if (!event.target.closest('.theme-picker')) {
      document.querySelector('[data-theme-toggle]')?.setAttribute('aria-expanded', 'false');
      const popover = document.querySelector('#theme-popover');
      if (popover) popover.hidden = true;
    }
  });
}

export function loadingPage() {
  app.innerHTML = `<div class="boot-screen"><span class="brand-mark">H</span><p>Loading dashboard</p><span class="loading-dots"><i></i><i></i><i></i></span></div>`;
}

export function optionLabel(options, id) {
  if (!id) return 'Not selected';
  return options.find(option => option.id === id)?.name || id;
}
