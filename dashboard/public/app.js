import { state, PUBLIC_PAGES, PAGE_TITLES, writeStorage } from './state.js';
import {
  api, applyTheme, avatarUrl, bindThemePicker, emptyState, escapeHtml, errorPanel,
  icon, loadingPage, loadTheme, navigate, notify, themePicker,
} from './core.js';
import { renderAuth } from './auth.js';
import { renderReference } from './reference.js';
import {
  loadGuild, renderAccount, renderAudit, renderBackups, renderCommands, renderMembers,
  renderNoGuild, renderOverview, renderSettings, resetGuildView,
} from './workspace.js';
import {
  renderAdminAudit, renderBot, renderBotServers, renderCommandStyles, renderDashboardUsers, renderDocsAi, renderEmojiSetup, renderMediaGalleries, renderTheme,
} from './admin.js';
import { closeImageCropper } from './image-cropper.js';

const app = document.querySelector('#app');
const SERVER_PAGES = new Set(['overview', 'settings', 'commands', 'members', 'audit', 'backups']);
const ADMIN_PAGES = new Set(['bot', 'theme', 'docsAi', 'users', 'servers', 'commandStyles', 'mediaGallery', 'adminAudit', 'emojiSetup']);
const WORKSPACE_NAV = [
  ['overview', 'Overview', 'grid'],
  ['settings', 'Server setup', 'settings'],
  ['commands', 'Commands', 'terminal'],
  ['members', 'Members', 'users'],
  ['audit', 'Audit log', 'clock'],
  ['backups', 'Backups & emojis', 'archive'],
];
const ADMIN_NAV = [
  ['bot', 'Bot control', 'bot'],
  ['theme', 'Theme manager', 'palette'],
  ['docsAi', 'Docs & AI', 'sparkle'],
  ['users', 'Dashboard users', 'account'],
  ['servers', 'Bot servers', 'server'],
  ['commandStyles', 'Response designer', 'image'],
  ['mediaGallery', 'Media Gallery', 'image'],
  ['emojiSetup', 'Emoji setup', 'smile'],
  ['adminAudit', 'Global audit', 'shield'],
];
let sessionError = '';

function pathToPage(pathname = location.pathname) {
  if (pathname === '/') return 'overview';
  if (pathname === '/login') return 'login';
  if (pathname === '/workspace/commands') return 'commands';
  const page = pathname.replace(/^\/+|\/+$/g, '');
  if (page === 'commands') return 'commandsReference';
  return Object.hasOwn(PAGE_TITLES, page) ? page : 'notFound';
}

function pageToPath(page) {
  if (page === 'overview') return '/';
  if (page === 'commands') return '/workspace/commands';
  if (page === 'commandsReference') return '/commands';
  return `/${page}`;
}

function navButton(page, label, iconName) {
  return `<a class="nav-button${state.page === page ? ' active' : ''}" href="${pageToPath(page)}" data-route="${page}" ${state.page === page ? 'aria-current="page"' : ''}>${icon(iconName, 18)}<span>${label}</span></a>`;
}

function renderShell() {
  document.body.style.overflow = '';
  const guildOptions = state.guilds.length
    ? state.guilds.map(guild => `<option value="${escapeHtml(guild.id)}" ${guild.id === state.guildId ? 'selected' : ''}>${escapeHtml(guild.name)}</option>`).join('')
    : '<option value="">No administrator servers</option>';
  app.innerHTML = `
    <div class="app-shell">
      <div class="sidebar-backdrop" data-sidebar-close hidden></div>
      <aside class="sidebar" id="dashboard-sidebar">
        <div class="sidebar-heading"><a class="brand" href="/" data-route="overview"><span class="brand-mark">H</span><span>herox<small>Community, sorted.</small></span></a><button class="icon-button mobile-only" type="button" data-sidebar-close aria-label="Close navigation">${icon('close', 18)}</button></div>
        <div class="workspace-switcher"><span class="nav-label">Current server</span>${state.guilds.length ? `<div class="guild-picker-wrap">${icon('server', 17)}<select id="guild-picker" aria-label="Select server">${guildOptions}</select>${icon('chevron', 14)}</div>` : `<button class="empty-guild-button" type="button" data-route="docs">Add Herox to a server ${icon('arrow', 14)}</button>`}</div>
        <nav class="nav-list" aria-label="Server workspace">${WORKSPACE_NAV.map(([page, label, iconName]) => navButton(page, label, iconName)).join('')}</nav>
        ${state.user.isBotAdmin ? `<span class="nav-label admin-nav-label">Bot administration</span><nav class="nav-list" aria-label="Bot administration">${ADMIN_NAV.map(([page, label, iconName]) => navButton(page, label, iconName)).join('')}</nav>` : ''}
        <div class="sidebar-spacer"></div>
        <nav class="resource-nav" aria-label="Resources">${navButton('docs', 'Documentation', 'book')}${navButton('faq', 'Help & FAQ', 'heart')}</nav>
        <div class="connection-card"><span class="status-dot"></span><div><strong>Discord connected</strong><span>Live server data</span></div>${icon('shield', 17)}</div>
        <div class="sidebar-user"><img class="avatar" src="${escapeHtml(avatarUrl(state.user))}" alt=""><div class="user-meta"><strong>${escapeHtml(state.user.username)}</strong><small>${state.user.isBotAdmin ? 'Bot administrator' : 'Server administrator'}</small></div><a class="icon-button small" href="/account" data-route="account" title="Account security" aria-label="Account security">${icon('settings', 16)}</a></div>
      </aside>
      <main class="main-area">
        <header class="topbar"><div class="topbar-title"><button class="icon-button mobile-only" type="button" data-sidebar-toggle aria-expanded="false" aria-controls="dashboard-sidebar" aria-label="Open navigation">${icon('menu', 20)}</button><div><span>${SERVER_PAGES.has(state.page) ? 'Server workspace' : ADMIN_PAGES.has(state.page) ? 'Bot administration' : 'Your account'}</span><h1>${escapeHtml(PAGE_TITLES[state.page] || 'Dashboard')}</h1></div></div><div class="topbar-tools">${themePicker()}<a class="secondary-button compact topbar-docs" href="/docs" data-route="docs">${icon('book', 15)} Docs</a><button class="icon-button" id="logout-button" type="button" title="Sign out" aria-label="Sign out">${icon('logout', 18)}</button></div></header>
        <section class="content" id="page-content"><div class="loader">Loading ${escapeHtml((PAGE_TITLES[state.page] || 'page').toLowerCase())}…</div></section>
      </main>
    </div>`;
  app.querySelector('#guild-picker')?.addEventListener('change', event => {
    state.guildId = event.target.value;
    resetGuildView();
    state.guild = null;
    navigate('overview');
  });
  app.querySelector('#logout-button').addEventListener('click', logout);
  app.querySelector('[data-sidebar-toggle]').addEventListener('click', toggleSidebar);
  app.querySelectorAll('[data-sidebar-close]').forEach(button => button.addEventListener('click', toggleSidebar));
  applyTheme();
}

function toggleSidebar() {
  const sidebar = app.querySelector('.sidebar');
  const backdrop = app.querySelector('.sidebar-backdrop');
  const toggle = app.querySelector('[data-sidebar-toggle]');
  if (!sidebar || !backdrop || !toggle) return;
  const open = !sidebar.classList.contains('open');
  sidebar.classList.toggle('open', open);
  backdrop.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  app.querySelector('.main-area').inert = open;
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) sidebar.querySelector('a, button, select')?.focus();
  else toggle.focus();
}

function handleSidebarKeydown(event) {
  const sidebar = app.querySelector('.sidebar.open');
  if (!sidebar) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    toggleSidebar();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = [...sidebar.querySelectorAll('a[href], button:not(:disabled), select:not(:disabled)')]
    .filter(element => element.getClientRects().length);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) return;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function handlePublicNavigationKeydown(event) {
  if (event.key !== 'Escape') return;
  const menuButton = app.querySelector('[data-mobile-menu]');
  if (menuButton?.getAttribute('aria-expanded') === 'true') {
    menuButton.setAttribute('aria-expanded', 'false');
    app.querySelector('#public-mobile-nav').hidden = true;
    menuButton.focus();
  }
  const themeToggle = app.querySelector('[data-theme-toggle]');
  if (themeToggle?.getAttribute('aria-expanded') === 'true') {
    themeToggle.setAttribute('aria-expanded', 'false');
    app.querySelector('#theme-popover').hidden = true;
    themeToggle.focus();
  }
}

async function refreshSession() {
  const [me, guildResult] = await Promise.all([api('/api/me'), api('/api/guilds')]);
  state.user = me.user;
  state.csrf = me.csrfToken;
  state.prefix = me.prefix || state.prefix;
  state.guilds = guildResult.guilds || [];
  if (!state.guilds.some(guild => guild.id === state.guildId)) state.guildId = state.guilds[0]?.id || '';
  resetGuildView();
  state.guild = null;
}

async function renderWorkspacePage(page) {
  const content = app.querySelector('#page-content');
  if (!content) return;
  try {
    if (SERVER_PAGES.has(page) && state.guildId) await loadGuild();
    if (page === 'overview') await renderOverview(content);
    else if (page === 'settings') await renderSettings(content);
    else if (page === 'commands') await renderCommands(content);
    else if (page === 'members') await renderMembers(content);
    else if (page === 'audit') await renderAudit(content);
    else if (page === 'backups') await renderBackups(content);
    else if (page === 'account') await renderAccount(content);
    else if (page === 'bot') await renderBot(content);
    else if (page === 'theme') await renderTheme(content);
    else if (page === 'docsAi') await renderDocsAi(content);
    else if (page === 'users') await renderDashboardUsers(content);
    else if (page === 'servers') await renderBotServers(content);
    else if (page === 'commandStyles') await renderCommandStyles(content);
    else if (page === 'mediaGallery') await renderMediaGalleries(content);
    else if (page === 'emojiSetup') await renderEmojiSetup(content);
    else if (page === 'adminAudit') await renderAdminAudit(content);
  } catch (error) {
    content.innerHTML = errorPanel(error);
    content.querySelector('[data-retry]')?.addEventListener('click', () => renderWorkspacePage(page));
  }
}

function renderForbidden() {
  const content = app.querySelector('#page-content');
  if (!content) return;
  content.innerHTML = `<section class="panel forbidden-panel">${emptyState('Bot administrator access required', 'This page is restricted to configured bot owner or administrator IDs.', '<a class="primary-button" href="/docs" data-route="docs">Back to documentation</a>')}</section>`;
}

function renderNotFound() {
  document.title = 'Page not found · Herox';
  app.innerHTML = `<div class="standalone-page"><a class="brand" href="/" data-route="docs"><span class="brand-mark">H</span><span>herox<small>Community, sorted.</small></span></a><section class="not-found-card"><img src="/assets/herox/embarrassed.jpg" alt="Herox reaction artwork"><span class="eyebrow">404 · Wrong turn</span><h1>This page wandered <em>off.</em></h1><p>The link may be outdated, or the page may have moved.</p><a class="primary-button" href="/docs" data-route="docs">${icon('book', 16)} Browse documentation</a></section></div>`;
  applyTheme();
}

async function renderRoute(page = pathToPage()) {
  closeImageCropper();
  state.page = page;
  if (page === 'notFound') return renderNotFound();
  if (page === 'login') {
    document.title = 'Sign in · Herox';
    const message = new URLSearchParams(location.search).get('error');
    return renderAuth(message || '');
  }
  if (PUBLIC_PAGES.has(page)) {
    await renderReference(page);
    applyTheme();
    return;
  }
  document.title = `${PAGE_TITLES[page] || 'Dashboard'} · Herox`;
  if (!state.user) {
    const message = sessionError;
    sessionError = '';
    return renderAuth(message, page === 'overview' ? '' : page);
  }
  if (ADMIN_PAGES.has(page) && !state.user.isBotAdmin) {
    renderShell();
    renderForbidden();
    return;
  }
  renderShell();
  await renderWorkspacePage(page);
}

async function logout() {
  const button = app.querySelector('#logout-button');
  if (button) button.disabled = true;
  try {
    await api('/api/logout', { method: 'POST', body: '{}' });
  } catch (error) {
    notify(error.message, true);
    if (button) button.disabled = false;
    return;
  }
  resetLocalSession();
  navigate('login', true);
}

function resetLocalSession() {
  state.user = null;
  state.csrf = '';
  state.guilds = [];
  state.guildId = '';
  state.guild = null;
  state.commandData = null;
  state.bot = null;
  writeStorage('herox_guild', '');
}

async function signedIn() {
  try {
    await refreshSession();
    let returnPage = '';
    try { returnPage = sessionStorage.getItem('herox_return_to') || ''; } catch { /* Optional storage. */ }
    try { sessionStorage.removeItem('herox_return_to'); } catch { /* Optional storage. */ }
    if (new URLSearchParams(location.search).has('signedIn')) {
      history.replaceState({ page: 'overview' }, '', '/');
    }
    navigate(returnPage && returnPage !== 'login' && Object.hasOwn(PAGE_TITLES, returnPage) ? returnPage : 'overview', true);
  } catch (error) {
    renderAuth(error.message);
  }
}

function bindNavigation() {
  document.addEventListener('click', event => {
    const link = event.target.closest('[data-route]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const page = link.dataset.route;
    if (pageToPath(page) === location.pathname) renderRoute(page);
    else navigate(page);
  });
  window.addEventListener('dashboard:navigate', event => {
    const page = event.detail?.page;
    if (!page || (page !== 'login' && !Object.hasOwn(PAGE_TITLES, page))) return;
    if (pageToPath(page) === location.pathname) renderRoute(page);
    else navigate(page);
  });
  window.addEventListener('popstate', () => renderRoute());
  document.addEventListener('keydown', event => {
    handleSidebarKeydown(event);
    handlePublicNavigationKeydown(event);
  });
  window.addEventListener('dashboard:signed-in', signedIn);
  window.addEventListener('dashboard:unauthorized', () => {
    resetLocalSession();
    navigate('login', true);
    notify('Your session expired. Sign in again.', true);
  });
}

async function initialize() {
  bindNavigation();
  bindThemePicker();
  loadingPage();
  await loadTheme();
  try {
    await refreshSession();
  } catch (error) {
    if (error.status === 401) resetLocalSession();
    else sessionError = error.message;
  }
  await renderRoute();
}

initialize();
