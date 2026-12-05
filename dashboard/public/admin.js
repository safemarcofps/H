import { state, writeStorage } from './state.js';
import {
  api, applyTheme, avatarUrl, emptyState, escapeHtml, formatDate, formatDuration,
  formatNumber, icon, notify, pageHeading, setBusy, statCard,
} from './core.js';
import { renderAudit } from './workspace.js';
import { selectBotImage } from './image-cropper.js';

const app = document.querySelector('#app');

export async function renderBot(content) {
  const [botResult, diagnostics] = await Promise.all([
    api('/api/admin/bot'),
    api('/api/admin/diagnostics'),
  ]);
  state.bot = botResult.bot;
  const bot = state.bot;
  content.innerHTML = `${pageHeading('Bot control', 'Update presence and the Discord profile. Discord may rate-limit identity and image changes.', 'Bot administration')}
    <div class="card-grid">${statCard('Gateway latency', bot.latency === null ? '—' : `${bot.latency} ms`, 'Discord websocket', 'activity')}${statCard('Servers', formatNumber(bot.guilds), 'Currently connected', 'server')}${statCard('Members', formatNumber(bot.users), 'Approximate across servers', 'users')}${statCard('Uptime', formatDuration(bot.uptime), 'Since process startup', 'clock')}</div>
    <section class="panel"><div class="panel-header"><div><h3>Runtime diagnostics</h3><p>Live process and dashboard health. Sensitive configuration values are not exposed.</p></div><span class="pill ${diagnostics.database === 'ready' && diagnostics.bot.ready ? 'pill-green' : 'pill-red'}">${diagnostics.database === 'ready' && diagnostics.bot.ready ? 'Healthy' : 'Needs attention'}</span></div>
      <div class="card-grid">${statCard('Database', diagnostics.database === 'ready' ? 'Connected' : 'Error', 'Dashboard SQLite', 'database')}${statCard('Loaded commands', formatNumber(diagnostics.bot.commandCount), `${formatNumber(diagnostics.bot.prefixCommands)} prefix · ${formatNumber(diagnostics.bot.slashCommands)} slash`, 'terminal')}${statCard('Active sessions', formatNumber(diagnostics.dashboard.activeSessions), `${formatNumber(diagnostics.dashboard.registeredUsers)} registered accounts`, 'users')}${statCard('Process memory', `${(diagnostics.memory.rss / 1024 / 1024).toFixed(1)} MiB`, `${escapeHtml(diagnostics.nodeVersion)} · ${formatDuration(diagnostics.processUptime * 1000)} process uptime`, 'activity')}</div>
    </section>
    <form class="panel" id="bot-form">
      <div class="panel-header"><div class="panel-title-with-icon"><span class="bot-avatar-wrap"><img class="bot-avatar" src="${escapeHtml(bot.avatar)}" alt=""></span><div><h3>Presence and identity</h3><p>The About field edits the Discord application description.</p></div></div><span class="pill pill-green">${escapeHtml(bot.status)}</span></div>
      <div class="settings-grid">
        <div class="field"><label for="bot-username">Bot username</label><input id="bot-username" name="username" minlength="2" maxlength="32" value="${escapeHtml(bot.username)}" required></div>
        <div class="field"><label for="bot-status">Status</label><select id="bot-status" name="status">${[['online', 'Online'], ['idle', 'Idle'], ['dnd', 'Do not disturb'], ['invisible', 'Invisible']].map(([value, label]) => `<option value="${value}" ${bot.status === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
        <div class="field"><label for="bot-activity">Activity text</label><input id="bot-activity" name="activity" maxlength="128" value="${escapeHtml(bot.activity)}" placeholder="Protecting your community"></div>
        <div class="field"><label for="bot-activity-type">Activity type</label><select id="bot-activity-type" name="activityType">${[[0, 'Playing'], [2, 'Listening to'], [3, 'Watching'], [5, 'Competing in']].map(([value, label]) => `<option value="${value}" ${Number(bot.activityType) === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
        <div class="field wide"><label for="bot-description">Application About / bio</label><textarea id="bot-description" name="description" rows="3" maxlength="400">${escapeHtml(bot.applicationDescription)}</textarea><small>Up to 400 characters. Some applications restrict profile edits.</small></div>
      </div>
      <div class="form-actions wide"><button class="primary-button" type="submit">${icon('check', 16)} Update bot</button><span class="hint">${icon('shield', 15)} Restricted to configured bot administrators.</span></div>
    </form>
    <div class="settings-grid profile-tools">
      <section class="panel tool-panel"><span class="tool-icon">${icon('account', 22)}</span><h3>Bot avatar</h3><p>Choose an image up to 15 MB. The cropped upload is resized to 512 × 512 and limited to 4 MB.</p><div class="profile-preview-row"><img class="profile-preview" src="${escapeHtml(bot.avatar)}" alt="Current bot avatar"><button class="secondary-button" type="button" data-profile-image="avatar">${icon('upload', 16)} Choose &amp; crop</button></div></section>
      <section class="panel tool-panel"><span class="tool-icon">${icon('image', 22)}</span><h3>Bot profile banner</h3><p>The crop ratio is 3:1. Discord may reject banners for unsupported applications.</p>${bot.banner ? `<img class="banner-preview" src="${escapeHtml(bot.banner)}" alt="Current bot banner">` : '<div class="banner-placeholder">No profile banner set</div>'}<button class="secondary-button" type="button" data-profile-image="banner">${icon('upload', 16)} Choose &amp; crop</button></section>
    </div>
    ${bot.applicationBanner ? `<section class="panel"><div class="panel-header"><div><h3>Application cover image</h3><p>Manage cover images in the Discord Developer Portal when the API does not allow changes.</p></div></div><img class="banner-preview" src="${escapeHtml(bot.applicationBanner)}" alt="Current application cover"></section>` : ''}`;
  content.querySelector('#bot-form').addEventListener('submit', updateBot);
  content.querySelectorAll('[data-profile-image]').forEach(button => button.addEventListener('click', () => {
    selectBotImage(button.dataset.profileImage, button, () => renderBot(app.querySelector('#page-content')));
  }));
}

async function updateBot(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const values = Object.fromEntries(new FormData(form));
  values.activityType = Number(values.activityType);
  setBusy(button, true, 'Updating…');
  try {
    await api('/api/admin/bot', { method: 'PATCH', body: JSON.stringify(values) });
    notify('Bot settings updated.');
    await renderBot(app.querySelector('#page-content'));
  } catch (error) {
    notify(error.message, true);
    setBusy(button, false);
  }
}

export async function renderTheme(content) {
  const { theme } = await api('/api/admin/theme');
  content.innerHTML = `${pageHeading('Theme manager', 'Publish a palette for the dashboard and choose the accent used in new bot replies.', 'Bot administration')}
    <form class="panel" id="theme-form">
      <div class="panel-header"><div><h3>Curated palettes</h3><p>Selecting a palette fills the color controls. You can fine-tune them before publishing.</p></div><span class="pill">9 presets</span></div>
      <div class="admin-palette-grid">${state.presets.map(preset => `<button type="button" class="admin-palette${preset.id === theme.palette ? ' active' : ''}" data-admin-palette="${preset.id}" aria-pressed="${preset.id === theme.palette}"><span class="palette-swatches">${preset.colors.map(color => `<i data-color="${color}"></i>`).join('')}</span><strong>${escapeHtml(preset.name)}</strong><small>${preset.colors.length} colors</small></button>`).join('')}</div>
      <div class="settings-grid theme-color-grid">
        <div class="field"><label for="theme-dashboard-accent">Dashboard accent</label><div class="color-field"><input id="theme-dashboard-accent" name="dashboardAccent" type="color" value="${escapeHtml(theme.dashboardAccent)}"><code>${escapeHtml(theme.dashboardAccent)}</code></div></div>
        <div class="field"><label for="theme-background">Dashboard background</label><div class="color-field"><input id="theme-background" name="dashboardBackground" type="color" value="${escapeHtml(theme.dashboardBackground)}"><code>${escapeHtml(theme.dashboardBackground)}</code></div><small>Light and dark contrast is adjusted automatically.</small></div>
      </div>
      <div class="form-actions wide"><button class="primary-button" type="submit">${icon('palette', 16)} Publish theme</button><span class="hint">Personal browser palettes remain available to each administrator.</span></div>
    </form>`;
  const form = content.querySelector('#theme-form');
  content.querySelectorAll('[data-admin-palette]').forEach(button => button.addEventListener('click', () => {
    const preset = state.presets.find(item => item.id === button.dataset.adminPalette);
    if (!preset) return;
    content.querySelectorAll('[data-admin-palette]').forEach(item => {
      const active = item === button;
      item.classList.toggle('active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    form.elements.dashboardAccent.value = preset.dashboardAccent;
    form.elements.dashboardBackground.value = preset.dashboardBackground;
    updateColorLabels(form);
  }));
  form.querySelectorAll('input[type="color"]').forEach(input => input.addEventListener('input', () => updateColorLabels(form)));
  form.addEventListener('submit', saveTheme);
}

function updateColorLabels(form) {
  form.querySelectorAll('input[type="color"]').forEach(input => {
    const code = input.closest('.color-field')?.querySelector('code');
    if (code) code.textContent = input.value.toUpperCase();
  });
}

async function saveTheme(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const palette = form.querySelector('[data-admin-palette].active')?.dataset.adminPalette;
  const values = Object.fromEntries(new FormData(form));
  setBusy(button, true, 'Publishing…');
  try {
    const result = await api('/api/admin/theme', { method: 'PATCH', body: JSON.stringify({ ...values, palette }) });
    state.theme = result.theme;
    state.localPalette = '';
    writeStorage('herox_palette', '');
    applyTheme();
    notify('Global theme published.');
    await renderTheme(app.querySelector('#page-content'));
  } catch (error) {
    notify(error.message, true);
    setBusy(button, false);
  }
}

export async function renderDocsAi(content) {
  const status = await api('/api/admin/ai/docs/status');
  content.innerHTML = `${pageHeading('Docs & AI', 'Review dashboard limits or ask the configured assistant a setup question.', 'Bot administration')}
    <div class="admin-info-grid">
      <section class="panel"><div class="panel-header"><div><h3>Access boundaries</h3><p>Permissions are checked on every server request.</p></div>${icon('shield', 20)}</div><ul class="check-list"><li>${icon('check', 15)} Server tools require current Administrator permission.</li><li>${icon('check', 15)} Bot-wide controls require a configured bot owner or administrator ID.</li><li>${icon('check', 15)} Backup restores validate IDs, commands, and aliases.</li></ul></section>
      <section class="panel"><div class="panel-header"><div><h3>AI privacy</h3><p>Only curated documentation and your question are sent.</p></div>${icon('lock', 20)}</div><ul class="check-list"><li>${icon('check', 15)} Never enter passwords, tokens, or OTP codes.</li><li>${icon('check', 15)} Do not include private server or member data.</li><li>${icon('check', 15)} Questions are limited to 10 per 10 minutes.</li></ul></section>
    </div>
    <section class="notice ai-status ${status.configured ? 'notice-success' : ''}">${icon(status.configured ? 'check' : 'close', 17)} ${status.configured ? `Gemini is configured with <strong>${escapeHtml(status.model)}</strong>.` : 'AI is not configured. Add a rotated <code>GEMINI_API_KEY</code> to the bot environment and restart.'}</section>
    <form class="panel" id="docs-ai-form"><div class="panel-header"><div><h3>Ask the docs assistant</h3><p>Answers are guidance only; the assistant cannot change bot settings.</p></div></div>
      <div class="settings-grid"><div class="field"><label for="docs-ai-mode">Answer mode</label><select id="docs-ai-mode" name="mode"><option value="general">General</option><option value="setup">Step-by-step setup</option><option value="commands">Commands and aliases</option><option value="troubleshooting">Troubleshooting</option></select></div>
      <div class="field"><label for="docs-ai-question">Your question</label><textarea id="docs-ai-question" name="prompt" rows="5" maxlength="2000" placeholder="How do I restore a server settings backup?" required></textarea><small><span id="docs-ai-count">0</span> / 2,000 characters</small></div></div>
      <div class="quick-prompts"><span class="muted">Quick prompts</span>${[
        'How do I configure verification and jail?',
        'How do I change this server’s prefix?',
        'Why is a command not responding?',
        'What does a settings backup contain?',
      ].map(prompt => `<button class="secondary-button compact" type="button" data-ai-prompt="${escapeHtml(prompt)}">${escapeHtml(prompt)}</button>`).join('')}</div>
      <button class="primary-button" type="submit" ${status.configured ? '' : 'disabled'}>${icon('sparkle', 16)} Ask docs assistant</button>
      <div class="ai-answer" id="docs-ai-answer" aria-live="polite" hidden><p id="docs-ai-answer-text"></p><button class="secondary-button compact" id="copy-ai-answer" type="button">Copy answer</button></div></form>`;
  const form = content.querySelector('#docs-ai-form');
  const question = form.elements.prompt;
  question.addEventListener('input', () => { content.querySelector('#docs-ai-count').textContent = String(question.value.length); });
  content.querySelectorAll('[data-ai-prompt]').forEach(button => button.addEventListener('click', () => {
    question.value = button.dataset.aiPrompt;
    content.querySelector('#docs-ai-count').textContent = String(question.value.length);
    question.focus();
  }));
  content.querySelector('#copy-ai-answer').addEventListener('click', async () => {
    const text = content.querySelector('#docs-ai-answer-text').textContent;
    try {
      await navigator.clipboard.writeText(text);
      notify('Answer copied.');
    } catch {
      notify('Could not access the clipboard. Select and copy the answer instead.', true);
    }
  });
  form.addEventListener('submit', askDocsAi);
}

async function askDocsAi(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const answer = form.querySelector('#docs-ai-answer');
  const answerText = form.querySelector('#docs-ai-answer-text');
  setBusy(button, true, 'Thinking…');
  answer.hidden = true;
  answerText.textContent = '';
  answer.classList.remove('error');
  try {
    const result = await api('/api/admin/ai/docs', { method: 'POST', body: JSON.stringify({ prompt: form.elements.prompt.value, mode: form.elements.mode.value }) });
    answerText.textContent = result.answer;
    answer.hidden = false;
    notify('Answer received.');
  } catch (error) {
    answerText.textContent = error.message;
    answer.hidden = false;
    answer.classList.add('error');
  } finally {
    setBusy(button, false);
  }
}

let dashboardUserSearch = '';
let dashboardUserPage = 1;

export async function renderDashboardUsers(content) {
  const query = new URLSearchParams({ page: String(dashboardUserPage) });
  if (dashboardUserSearch) query.set('search', dashboardUserSearch);
  const result = await api(`/api/admin/users?${query}`);
  dashboardUserPage = result.page;
  const { users, total, totalPages } = result;
  content.innerHTML = `${pageHeading('Dashboard users', 'Search registered accounts and review sign-in activity. Password hashes, session tokens, and IP addresses are never displayed.', 'Bot administration')}
    <section class="panel"><div class="panel-header"><div><h3>Registered accounts</h3><p>${dashboardUserSearch ? `Results matching “${escapeHtml(dashboardUserSearch)}”.` : 'Most recently active accounts.'}</p></div><span class="pill">${formatNumber(total)} accounts</span></div>
      <form class="inline-form" id="dashboard-user-search"><div class="field"><label for="dashboard-user-query">Find an account</label><input id="dashboard-user-query" name="search" type="search" maxlength="100" value="${escapeHtml(dashboardUserSearch)}" placeholder="Username, email, or Discord ID"></div><button class="primary-button" type="submit">${icon('search', 16)} Search</button>${dashboardUserSearch ? '<button class="secondary-button" id="clear-dashboard-user-search" type="button">Clear</button>' : ''}</form>
      ${users.length ? `<div class="table-wrap spaced-top"><table><thead><tr><th>Discord account</th><th>Linked email</th><th>Created</th><th>Last sign-in</th><th>Active sessions</th></tr></thead><tbody>${users.map(user => `<tr><td><div class="table-main"><img class="avatar" src="${escapeHtml(avatarUrl({ id: user.discord_id, avatar: user.avatar }))}" alt="" loading="lazy"><span>${escapeHtml(user.username)}</span></div><small class="muted">${escapeHtml(user.discord_id)}</small></td><td>${escapeHtml(user.email || 'Discord OAuth only')}</td><td>${escapeHtml(formatDate(user.created_at))}</td><td>${escapeHtml(formatDate(user.last_login_at))}</td><td>${formatNumber(user.active_sessions)}</td></tr>`).join('')}</tbody></table></div>` : emptyState('No matching accounts', 'Try another username, email, or Discord ID.')}
      <div class="pagination"><button class="secondary-button compact" id="previous-dashboard-users" type="button" ${dashboardUserPage <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${dashboardUserPage} of ${totalPages}</span><button class="secondary-button compact" id="next-dashboard-users" type="button" ${dashboardUserPage >= totalPages ? 'disabled' : ''}>Next</button></div></section>`;
  content.querySelector('#dashboard-user-search').addEventListener('submit', event => {
    event.preventDefault();
    dashboardUserSearch = event.currentTarget.elements.search.value.trim();
    dashboardUserPage = 1;
    renderDashboardUsers(content).catch(error => notify(error.message, true));
  });
  content.querySelector('#clear-dashboard-user-search')?.addEventListener('click', () => {
    dashboardUserSearch = '';
    dashboardUserPage = 1;
    renderDashboardUsers(content).catch(error => notify(error.message, true));
  });
  content.querySelector('#previous-dashboard-users').addEventListener('click', () => {
    dashboardUserPage = Math.max(1, dashboardUserPage - 1);
    renderDashboardUsers(content).catch(error => notify(error.message, true));
  });
  content.querySelector('#next-dashboard-users').addEventListener('click', () => {
    dashboardUserPage = Math.min(totalPages, dashboardUserPage + 1);
    renderDashboardUsers(content).catch(error => notify(error.message, true));
  });
}

export async function renderBotServers(content) {
  const { guilds } = await api('/api/admin/servers');
  content.innerHTML = `${pageHeading('Bot servers', 'Servers where Herox is currently installed.', 'Bot administration')}
    <section class="panel"><div class="panel-header"><div><h3>Connected servers</h3><p>Server administrators can manage only servers they currently administer.</p></div><span class="pill pill-green">${guilds.length} connected</span></div>${guilds.length ? `<div class="server-grid">${guilds.map(guild => `<article class="server-card"><div class="server-card-top">${guild.icon ? `<img class="server-icon large" src="${escapeHtml(guild.icon)}" alt="" loading="lazy">` : `<span class="server-icon large server-initial">${escapeHtml(guild.name.charAt(0))}</span>`}<div><h3>${escapeHtml(guild.name)}</h3><code>${escapeHtml(guild.id)}</code></div></div><div class="server-card-stats"><span><strong>${formatNumber(guild.memberCount)}</strong> members</span><span><strong>${escapeHtml(guild.ownerId)}</strong> owner ID</span></div></article>`).join('')}</div>` : emptyState('No connected servers', 'Invite the bot to a server to see it here.')}</section>`;
}

export async function renderCommandStyles(content) {
  const { commands, styles } = await api('/api/admin/command-styles');
  if (!commands.length) {
    content.innerHTML = `${pageHeading('Response designer', 'Customize command reply text and typography without editing command files.', 'Bot administration')}${emptyState('No commands found', 'Commands will appear here after they are loaded.')}`;
    return;
  }
  content.innerHTML = `${pageHeading('Response designer', 'Customize command reply text and Unicode text styles without editing code.', 'Bot administration')}
    <section class="notice spaced-top">${icon('shield', 17)} Changes apply to Components V2 containers created during command replies. Discord controls the actual message font; optional Unicode styles are visual text transformations and may affect accessibility. Use <code>{{text}}</code> in a template to keep the original dynamic content. Use the separate Media Gallery page for every existing gallery and new gallery images.</section>
    <form class="panel spaced-top" id="command-style-form">
      <div class="field"><label for="style-command">Command</label><select id="style-command" name="commandName">${commands.map(command => `<option value="${escapeHtml(command.name)}">${escapeHtml(command.name)} — ${escapeHtml(command.description)}</option>`).join('')}</select></div>
      <div class="settings-grid">
        <div class="field"><label for="style-title">Title template</label><input id="style-title" name="titleTemplate" maxlength="1000" placeholder="{{text}}"></div>
        <div class="field"><label for="style-font">Text appearance</label><select id="style-font" name="fontStyle"><option value="native">Native Discord text</option><option value="bold">Unicode bold</option><option value="italic">Unicode italic</option><option value="monospace">Unicode monospace</option><option value="doubleStruck">Unicode double-struck</option></select></div>
        <div class="field wide"><label for="style-body">Body template</label><textarea id="style-body" name="bodyTemplate" rows="4" maxlength="2000" placeholder="{{text}}"></textarea><small>Applied to each non-title text component for this command.</small></div>
        <div class="field wide"><label>Find and replace</label><div id="style-replacements"></div><button class="secondary-button compact" id="add-style-replacement" type="button">${icon('plus', 15)} Add replacement</button></div>
      </div>
      <div class="form-actions"><button class="primary-button" type="submit">${icon('check', 16)} Save command appearance</button><button class="secondary-button" id="reset-command-style" type="button">Reset this command</button></div>
    </form>`;

  const form = content.querySelector('#command-style-form');
  const commandSelect = form.elements.commandName;
  const renderReplacements = replacements => {
    content.querySelector('#style-replacements').innerHTML = replacements.map((item, index) => `
      <div class="settings-grid style-replacement-row">
        <div class="field"><label for="style-find-${index}">Find</label><input id="style-find-${index}" name="find" maxlength="200" value="${escapeHtml(item.find)}"></div>
        <div class="field"><label for="style-replace-${index}">Replace with</label><input id="style-replace-${index}" name="replace" maxlength="500" value="${escapeHtml(item.replace)}"></div>
        <button class="secondary-button compact" type="button" data-remove-replacement="${index}" aria-label="Remove replacement">Remove</button>
      </div>`).join('');
  };
  const loadStyle = () => {
    const style = styles[commandSelect.value] || {};
    form.elements.titleTemplate.value = style.titleTemplate || '';
    form.elements.bodyTemplate.value = style.bodyTemplate || '';
    form.elements.fontStyle.value = style.fontStyle || 'native';
    renderReplacements(style.replacements || []);
  };
  commandSelect.addEventListener('change', loadStyle);
  content.querySelector('#add-style-replacement').addEventListener('click', () => {
    const current = [...form.querySelectorAll('[name="find"]')].map((input, index) => ({
      find: input.value,
      replace: form.querySelectorAll('[name="replace"]')[index].value,
    }));
    if (current.length >= 20) return notify('A command can have up to 20 text replacements.', true);
    current.push({ find: '', replace: '' });
    renderReplacements(current);
  });
  content.querySelector('#style-replacements').addEventListener('click', event => {
    const button = event.target.closest('[data-remove-replacement]');
    if (!button) return;
    const index = Number(button.dataset.removeReplacement);
    const current = [...form.querySelectorAll('[name="find"]')].map((input, itemIndex) => ({
      find: input.value,
      replace: form.querySelectorAll('[name="replace"]')[itemIndex].value,
    })).filter((_, itemIndex) => itemIndex !== index);
    renderReplacements(current);
  });
  form.addEventListener('submit', event => saveCommandStyle(event, form, styles));
  content.querySelector('#reset-command-style').addEventListener('click', async event => {
    const button = event.currentTarget;
    await submitCommandStyle(button, commandSelect.value, {}, styles);
  });
  loadStyle();
}

async function saveCommandStyle(event, form, styles) {
  event.preventDefault();
  const replacements = [...form.querySelectorAll('[name="find"]')].map((input, index) => ({
    find: input.value,
    replace: form.querySelectorAll('[name="replace"]')[index].value,
  }));
  const style = {
    titleTemplate: form.elements.titleTemplate.value,
    bodyTemplate: form.elements.bodyTemplate.value,
    replacements: replacements.filter(item => item.find.trim()),
    fontStyle: form.elements.fontStyle.value,
  };
  await submitCommandStyle(form.querySelector('button[type="submit"]'), form.elements.commandName.value, style, styles);
}

async function submitCommandStyle(button, commandName, style, styles) {
  setBusy(button, true, 'Saving…');
  try {
    const result = await api('/api/admin/command-styles', {
      method: 'PATCH',
      body: JSON.stringify({ commandName, style }),
    });
    styles[commandName] = result.style;
    notify('Command appearance saved.');
    await renderCommandStyles(app.querySelector('#page-content'));
  } catch (error) {
    notify(error.message, true);
    setBusy(button, false);
  }
}

export async function renderMediaGalleries(content) {
  const { galleries, commands } = await api('/api/admin/media-galleries');
  const builtIn = galleries.filter(gallery => !gallery.custom);
  const custom = galleries.filter(gallery => gallery.custom);
  const galleryCard = gallery => {
    const preview = gallery.urls?.[0] && !gallery.urls[0].startsWith('attachment://')
      ? `<img class="banner-preview" src="${escapeHtml(gallery.urls[0])}" alt="" loading="lazy">`
      : `<div class="banner-placeholder">${gallery.dynamic && !gallery.customized ? 'Uses a live image supplied by the command' : 'No gallery image configured'}</div>`;
    const dynamicHelp = gallery.dynamic && !gallery.customized
      ? '<small>The original image is generated at runtime. Add a URL here to replace it, or remove the gallery.</small>'
      : '<small>Enter up to 10 HTTPS image URLs, one per line. A blank list removes or disables this gallery.</small>';
    return `<article class="server-card" data-gallery-card="${escapeHtml(gallery.id)}" data-gallery-search="${escapeHtml(`${gallery.label} ${gallery.source || gallery.command || ''}`.toLowerCase())}">
      <div class="server-card-top"><div><h3>${escapeHtml(gallery.label)}</h3><span class="muted">${escapeHtml(gallery.source || `Command: ${gallery.command}`)}</span></div><span class="pill${gallery.enabled ? ' pill-green' : ''}">${gallery.enabled ? 'Enabled' : 'Removed'}</span></div>
      ${preview}
      <div class="field"><label for="gallery-urls-${escapeHtml(gallery.id)}">Image URLs</label><textarea id="gallery-urls-${escapeHtml(gallery.id)}" rows="3" data-gallery-urls>${escapeHtml((gallery.urls || []).join('\n'))}</textarea>${dynamicHelp}</div>
      ${gallery.custom ? `<div class="field"><label for="gallery-mode-${escapeHtml(gallery.id)}">When this command already has a gallery</label><select id="gallery-mode-${escapeHtml(gallery.id)}" data-gallery-mode><option value="append" ${gallery.mode === 'append' ? 'selected' : ''}>Append another gallery</option><option value="replace" ${gallery.mode === 'replace' ? 'selected' : ''}>Replace existing galleries</option></select></div>` : ''}
      <div class="form-actions"><button class="primary-button" type="button" data-gallery-action="save">${icon('check', 16)} Save</button><button class="secondary-button" type="button" data-gallery-action="${gallery.custom ? 'delete' : 'remove'}">${gallery.custom ? 'Delete gallery' : 'Remove gallery'}</button>${gallery.custom ? '' : `<button class="secondary-button" type="button" data-gallery-action="restore">Restore original</button>`}</div>
    </article>`;
  };
  content.innerHTML = `${pageHeading('Media Gallery', 'Replace, remove, restore, or add gallery images used by Herox commands and panels.', 'Bot administration')}
    <section class="notice spaced-top">${icon('image', 17)} ${builtIn.length} existing gallery locations are registered across command and interaction files. Existing dynamic images (such as server banners or generated GIFs) stay dynamic until you override them. Custom galleries can be attached to any command.</section>
    <form class="panel spaced-top" id="add-media-gallery-form">
      <div class="panel-header"><div><h3>Add a gallery to a command</h3><p>Added galleries appear in that command’s Components V2 replies. Plain-text replies do not support galleries.</p></div></div>
      <div class="settings-grid">
        <div class="field"><label for="new-gallery-command">Command</label><select id="new-gallery-command" name="command">${commands.map(command => `<option value="${escapeHtml(command.name)}">${escapeHtml(command.name)} — ${escapeHtml(command.description)}</option>`).join('')}</select></div>
        <div class="field"><label for="new-gallery-label">Gallery name</label><input id="new-gallery-label" name="label" maxlength="80" placeholder="Welcome panel images" required></div>
        <div class="field wide"><label for="new-gallery-urls">Image URLs</label><textarea id="new-gallery-urls" name="urls" rows="3" placeholder="https://example.com/image.png" required></textarea><small>Use up to 10 publicly accessible HTTPS image URLs, one per line.</small></div>
        <div class="field"><label for="new-gallery-mode">How to apply it</label><select id="new-gallery-mode" name="mode"><option value="append">Append to existing galleries</option><option value="replace">Replace existing galleries</option></select></div>
      </div>
      <div class="form-actions"><button class="primary-button" type="submit">${icon('plus', 16)} Add gallery</button></div>
    </form>
    <section class="panel spaced-top"><div class="field"><label for="media-gallery-filter">Find a gallery</label><input id="media-gallery-filter" type="search" placeholder="Search command or file name"></div></section>
    <section class="server-grid spaced-top" id="media-gallery-list">${[...builtIn, ...custom].map(galleryCard).join('')}</section>`;

  content.querySelector('#add-media-gallery-form').addEventListener('submit', addMediaGallery);
  content.querySelector('#media-gallery-filter').addEventListener('input', event => {
    const query = event.currentTarget.value.trim().toLowerCase();
    content.querySelectorAll('[data-gallery-card]').forEach(card => {
      card.hidden = !card.dataset.gallerySearch.includes(query);
    });
  });
  content.querySelectorAll('[data-gallery-card]').forEach(card => {
    card.querySelectorAll('[data-gallery-action]').forEach(button => button.addEventListener('click', () => manageMediaGallery(button, card)));
  });
}

async function addMediaGallery(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const urls = form.elements.urls.value.split(/\r?\n/).map(url => url.trim()).filter(Boolean);
  setBusy(button, true, 'Adding…');
  try {
    await api('/api/admin/media-galleries', {
      method: 'POST',
      body: JSON.stringify({
        command: form.elements.command.value,
        label: form.elements.label.value,
        urls,
        mode: form.elements.mode.value,
      }),
    });
    notify('Media gallery added.');
    await renderMediaGalleries(app.querySelector('#page-content'));
  } catch (error) {
    notify(error.message, true);
    setBusy(button, false);
  }
}

async function manageMediaGallery(button, card) {
  const galleryId = card.dataset.galleryCard;
  const action = button.dataset.galleryAction;
  const mode = card.querySelector('[data-gallery-mode]')?.value || 'append';
  const urls = (card.querySelector('[data-gallery-urls]')?.value || '').split(/\r?\n/).map(url => url.trim()).filter(Boolean);
  setBusy(button, true, action === 'save' ? 'Saving…' : 'Updating…');
  try {
    if (action === 'restore' || action === 'delete') {
      await api(`/api/admin/media-galleries/${encodeURIComponent(galleryId)}`, { method: 'DELETE' });
    } else {
      await api(`/api/admin/media-galleries/${encodeURIComponent(galleryId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          enabled: action === 'save' && urls.length > 0,
          urls: action === 'save' ? urls : [],
          mode,
        }),
      });
    }
    notify(action === 'restore' ? 'Original gallery restored.' : action === 'delete' ? 'Gallery deleted.' : action === 'remove' ? 'Gallery removed.' : 'Gallery updated.');
    await renderMediaGalleries(app.querySelector('#page-content'));
  } catch (error) {
    notify(error.message, true);
    setBusy(button, false);
  }
}

export async function renderEmojiSetup(content) {
  const result = await api('/api/admin/emojis');
  const manageableGuilds = result.guilds.filter(guild => guild.canManageExpressions);
  const batchOptions = Array.from({ length: result.batchCount }, (_, index) => {
    const first = index * result.batchSize + 1;
    const last = Math.min(first + result.batchSize - 1, result.requiredCount);
    return `<option value="${index + 1}">Batch ${index + 1}: emojis ${first}–${last}</option>`;
  }).join('');
  content.innerHTML = `${pageHeading('Emoji setup', 'Choose an existing server and install the catalog in 30-emoji batches.', 'Bot administration')}
    <section class="notice spaced-top">${icon('shield', 17)} Discord bot accounts cannot create servers, and this setup will not use a selfbot. Create any needed servers yourself, invite Herox, and grant Manage Expressions. Then select a target server and batch below; each batch contains at most ${result.batchSize} custom emojis.</section>
    ${manageableGuilds.length ? `<section class="panel spaced-top"><div class="panel-header"><div><h3>Install an emoji batch</h3><p>${result.requiredCount} catalog emojis across ${result.batchCount} batches. You can assign each batch to a different eligible server.</p></div></div>
      <form class="inline-form" id="emoji-batch-form"><div class="field"><label for="emoji-batch-target">Target server</label><select id="emoji-batch-target" name="targetGuildId">${manageableGuilds.map(guild => `<option value="${escapeHtml(guild.id)}">${escapeHtml(guild.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="emoji-batch-number">Batch</label><select id="emoji-batch-number" name="batch">${batchOptions}</select></div>
      <button class="primary-button" type="submit">${icon('smile', 16)} Install batch</button></form>
      <div class="result-list spaced-top" id="admin-emoji-result" aria-live="polite"></div></section>` : emptyState('No eligible servers', 'Herox must be installed in a server you administer, and its bot role needs Manage Expressions permission.')}
    ${result.guilds.length ? `<section class="server-grid spaced-top">${result.guilds.map(guild => `<article class="server-card">
      <div class="server-card-top">${guild.icon ? `<img class="server-icon large" src="${escapeHtml(guild.icon)}" alt="" loading="lazy">` : `<span class="server-icon large server-initial">${escapeHtml(guild.name.charAt(0))}</span>`}<div><h3>${escapeHtml(guild.name)}</h3><span class="muted">${guild.installedCount}/${result.requiredCount} catalog emojis present · ${guild.serverEmojiCount} total server emojis</span></div></div>
      <div class="form-actions"><span class="pill ${guild.canManageExpressions ? 'pill-green' : 'pill-red'}">${guild.canManageExpressions ? 'Ready for batches' : 'Manage Expressions required'}</span></div>
    </article>`).join('')}</section>` : ''}
    <div class="result-list spaced-top" id="admin-emoji-result-fallback" aria-live="polite"></div>`;
  content.querySelector('#emoji-batch-form')?.addEventListener('submit', installRequiredEmojiBatch);
}

async function installRequiredEmojiBatch(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const resultElement = app.querySelector('#admin-emoji-result');
  const batch = Number(form.elements.batch.value);
  setBusy(button, true, 'Installing…');
  resultElement.textContent = `Installing batch ${batch} and configuring Herox to use the target server’s local emoji IDs…`;
  try {
    const result = await api('/api/admin/emojis/clone', {
      method: 'POST',
      body: JSON.stringify({ targetGuildId: form.elements.targetGuildId.value, batch }),
    });
    resultElement.textContent = `Batch ${result.batch}/${result.batchCount} (emojis ${result.firstIndex}–${result.lastIndex}): copied ${result.copied.length}; already present ${result.skipped.length}; failed ${result.failed.length}.${result.failed.length ? ` ${result.failed.map(item => `${item.name}: ${item.reason}`).join(' · ')}` : ''}`;
    notify(`Emoji batch ${result.batch} finished.`);
    await renderEmojiSetup(app.querySelector('#page-content'));
  } catch (error) {
    resultElement.textContent = error.message;
    notify(error.message, true);
    setBusy(button, false);
  }
}

export async function renderAdminAudit(content) {
  await renderAudit(content, true);
}
