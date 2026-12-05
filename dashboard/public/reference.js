import { state } from './state.js';
import {
  api, copyText, emptyState, errorPanel, escapeHtml, formatDuration, formatNumber, icon,
  pageHeading, setBusy, themePicker,
} from './core.js';
import { CHANGELOG, DOCS_SECTIONS, EMBED_PRESETS, FAQ_GROUPS, PRIVACY_SECTIONS, REACTIONS } from './content.js';

const app = document.querySelector('#app');
let referenceCommands = [];
let commandCategory = 'all';

const NAV_ITEMS = [
  ['docs', 'Docs', 'book'],
  ['commandsReference', 'Commands', 'terminal'],
  ['embeds', 'Embeds', 'code'],
  ['variables', 'Variables', 'sparkle'],
  ['changelog', 'Updates', 'clock'],
  ['faq', 'FAQ', 'heart'],
];

export async function renderReference(page) {
  state.page = page;
  document.title = `${pageTitle(page)} · Herox`;
  app.innerHTML = `
    <div class="public-shell">
      <header class="public-header"><div class="public-header-inner">
        <a class="brand" href="/" data-route="docs"><span class="brand-mark">H</span><span>herox<small>Community, sorted.</small></span></a>
        <nav class="public-nav" aria-label="Resources">${NAV_ITEMS.map(([id, label]) => `<a href="/${routePath(id)}" data-route="${id}" class="${page === id ? 'active' : ''}">${label}</a>`).join('')}</nav>
        <div class="public-actions">${themePicker()}<a class="secondary-button compact" href="${state.user ? '/' : '/login'}" data-route="${state.user ? 'overview' : 'login'}">${icon('grid', 15)} Dashboard</a><button class="icon-button mobile-menu-button" type="button" data-mobile-menu aria-expanded="false" aria-controls="public-mobile-nav" aria-label="Open navigation">${icon('menu', 20)}</button></div>
      </div><nav class="public-mobile-nav" id="public-mobile-nav" aria-label="Mobile resources" hidden>${NAV_ITEMS.map(([id, label]) => `<a href="/${routePath(id)}" data-route="${id}">${label}</a>`).join('')}<a href="${state.user ? '/' : '/login'}" data-route="${state.user ? 'overview' : 'login'}">Dashboard</a></nav></header>
      <main id="reference-content" class="reference-content"><div class="loader">Loading reference…</div></main>
      <footer class="public-footer"><div><a class="brand footer-brand" href="/" data-route="docs"><span class="brand-mark small">H</span><span>herox</span></a><p>A calm control center for Discord communities.</p></div><div class="footer-links"><a href="/docs" data-route="docs">Docs</a><a href="/faq" data-route="faq">FAQ</a><a href="/privacy" data-route="privacy">Privacy</a><a href="/status" data-route="status">Status</a></div><span class="footer-note">Independent bot. Not affiliated with Discord.</span></footer>
    </div>`;
  const content = app.querySelector('#reference-content');
  app.querySelector('[data-mobile-menu]').addEventListener('click', event => {
    const button = event.currentTarget;
    const open = button.getAttribute('aria-expanded') !== 'true';
    const navigation = app.querySelector('#public-mobile-nav');
    button.setAttribute('aria-expanded', String(open));
    navigation.hidden = !open;
    if (open) navigation.querySelector('a')?.focus();
  });
  try {
    if (page === 'docs') renderDocs(content);
    else if (page === 'commandsReference') await renderCommandsReference(content);
    else if (page === 'embeds') renderEmbeds(content);
    else if (page === 'variables') renderVariables(content);
    else if (page === 'faq') renderFaq(content);
    else if (page === 'changelog') renderChangelog(content);
    else if (page === 'privacy') renderPrivacy(content);
    else if (page === 'status') await renderStatus(content);
    else if (page === 'reactions') renderReactions(content);
  } catch (error) {
    content.innerHTML = errorPanel(error);
    content.querySelector('[data-retry]')?.addEventListener('click', () => renderReference(page));
  }
}

function pageTitle(page) {
  return ({ commandsReference: 'Command explorer', variables: 'Template lab' })[page] || page.charAt(0).toUpperCase() + page.slice(1);
}

function routePath(page) {
  return page === 'commandsReference' ? 'commands' : page;
}

function referenceHero(eyebrow, title, description, action = '') {
  return `<section class="reference-hero"><div><span class="eyebrow">${escapeHtml(eyebrow)}</span><h1>${title}</h1><p>${escapeHtml(description)}</p>${action}</div><div class="reference-hero-art"><img src="/assets/herox/cross.jpg" alt="Herox reaction artwork"></div></section>`;
}

function renderDocs(content) {
  content.innerHTML = `${referenceHero('Reference library', 'Everything you need to <em>get set up.</em>', 'Practical guides for verification, moderation, community tools, commands, backups, account safety, and themes.')}
    <div class="docs-layout">
      <aside class="docs-sidebar"><span class="nav-label">On this page</span>${DOCS_SECTIONS.map(section => `<a href="#${section.id}" data-doc-link="${section.id}">${escapeHtml(section.title)}</a>`).join('')}<a class="docs-help" href="/faq" data-route="faq">${icon('heart', 15)} Need a quick answer?</a></aside>
      <article class="docs-article">${DOCS_SECTIONS.map(section => `<section class="doc-section" id="${section.id}"><span class="eyebrow">${escapeHtml(section.label)}</span><h2>${escapeHtml(section.title)}</h2><p class="doc-intro">${escapeHtml(section.intro)}</p>${section.blocks.map(block => `<div class="doc-block"><h3>${escapeHtml(block.heading)}</h3><p>${escapeHtml(block.body)}</p></div>`).join('')}</section>`).join('')}
        <section class="reference-cta"><div><span class="eyebrow">Ready to configure?</span><h2>Open your server workspace.</h2><p>Sign in with Discord to manage the servers you administer.</p></div><a class="primary-button" href="${state.user ? '/' : '/login'}" data-route="${state.user ? 'overview' : 'login'}">Open dashboard ${icon('arrow', 16)}</a></section>
      </article>
    </div>`;
  content.querySelectorAll('[data-doc-link]').forEach(link => link.addEventListener('click', () => {
    content.querySelectorAll('[data-doc-link]').forEach(item => item.classList.toggle('active', item === link));
  }));
}

async function renderCommandsReference(content) {
  content.innerHTML = `${referenceHero('Command explorer', 'Find the right <em>command.</em>', 'Search the prefix and slash commands loaded by this bot. Copy a command syntax or open the dashboard to manage server-specific settings.')}
    <section class="reference-toolbar"><label class="search-field">${icon('search', 17)}<input id="command-search" type="search" placeholder="Search commands, aliases, or descriptions" aria-label="Search commands"></label><select id="command-category" aria-label="Filter by category"><option value="all">All categories</option></select></section>
    <div id="command-results"><div class="loader">Loading commands…</div></div>`;
  const load = async () => {
    const target = content.querySelector('#command-results');
    target.innerHTML = '<div class="loader">Loading commands…</div>';
    try {
      const result = await api('/api/reference/commands');
      referenceCommands = result.commands || [];
      state.prefix = result.prefix || state.prefix;
      const categories = [...new Set(referenceCommands.map(command => command.category))].sort();
      if (commandCategory !== 'all' && !categories.includes(commandCategory)) commandCategory = 'all';
      content.querySelector('#command-category').innerHTML = '<option value="all">All categories</option>' + categories.map(category => `<option value="${escapeHtml(category)}" ${commandCategory === category ? 'selected' : ''}>${escapeHtml(category)}</option>`).join('');
      content.querySelector('#command-search').addEventListener('input', renderCommandResults);
      content.querySelector('#command-category').addEventListener('change', event => {
        commandCategory = event.target.value;
        renderCommandResults();
      });
      renderCommandResults();
    } catch (error) {
      target.innerHTML = errorPanel(error);
      target.querySelector('[data-retry]')?.addEventListener('click', load);
    }
  };
  await load();
}

function renderCommandResults() {
  const target = app.querySelector('#command-results');
  if (!target) return;
  const query = (app.querySelector('#command-search')?.value || '').trim().toLowerCase();
  const commands = referenceCommands.filter(command => {
    const matchesCategory = commandCategory === 'all' || command.category === commandCategory;
    const haystack = `${command.name} ${command.description} ${command.aliases.join(' ')}`.toLowerCase();
    return matchesCategory && (!query || haystack.includes(query));
  });
  target.innerHTML = commands.length
    ? `<div class="result-count">${commands.length} command${commands.length === 1 ? '' : 's'}</div><div class="command-reference-grid">${commands.map(command => {
      const invocation = command.prefix ? `${state.prefix}${command.usage}` : command.usage;
      const commandTypes = [command.prefix ? 'Prefix' : '', command.slash ? 'Slash' : ''].filter(Boolean).join(' · ');
      return `<article class="command-reference-card"><div class="card-top"><span class="pill">${escapeHtml(command.category)}</span><button class="icon-button small" type="button" data-copy-command="${escapeHtml(invocation)}" aria-label="Copy ${escapeHtml(command.name)}">${icon('copy', 15)}</button></div><h3>${escapeHtml(command.name)}</h3><p>${escapeHtml(command.description || 'No description provided.')}</p><code>${escapeHtml(invocation)}</code>${commandTypes ? `<small class="muted">${escapeHtml(commandTypes)}</small>` : ''}${command.aliases.length ? `<div class="alias-list">Aliases: ${command.aliases.map(alias => `<span>${escapeHtml(alias)}</span>`).join('')}</div>` : ''}</article>`;
    }).join('')}</div>`
    : emptyState('No matching commands', 'Try a different search term or category.');
  target.querySelectorAll('[data-copy-command]').forEach(button => button.addEventListener('click', () => copyText(button.dataset.copyCommand)));
}

function renderEmbeds(content) {
  state.embedDraft = { ...EMBED_PRESETS.welcome };
  state.embedFields = [{ name: 'Getting started', value: 'Read the rules and choose your roles.', inline: true }];
  content.innerHTML = `${referenceHero('Embed studio', 'Build a clear <em>Discord embed.</em>', 'A private, browser-only preview tool. Nothing is sent to Discord and no message is posted.')}
    <div class="embed-presets"><span>Start from a preset</span>${Object.entries(EMBED_PRESETS).map(([id, preset]) => `<button class="chip" type="button" data-embed-preset="${id}">${escapeHtml(preset.title)}</button>`).join('')}</div>
    <div class="embed-layout">
      <form class="panel embed-editor" id="embed-form">
        <div class="panel-header"><div><h3>Content</h3><p>Keep it clear and within Discord embed limits.</p></div></div>
        <div class="field"><label for="embed-author">Author</label><input id="embed-author" name="author" maxlength="256" value="${escapeHtml(state.embedDraft.author)}"></div>
        <div class="field"><label for="embed-title">Title</label><input id="embed-title" name="title" maxlength="256" value="${escapeHtml(state.embedDraft.title)}"></div>
        <div class="field"><label for="embed-title-url">Title URL</label><input id="embed-title-url" name="titleUrl" type="url" placeholder="https://example.com"></div>
        <div class="field"><label for="embed-description">Description</label><textarea id="embed-description" name="description" rows="6" maxlength="4096">${escapeHtml(state.embedDraft.description)}</textarea><small><span id="embed-description-count">0</span> / 4096</small></div>
        <div class="field"><label for="embed-color">Accent color</label><div class="color-field"><input id="embed-color" name="color" type="color" value="${state.embedDraft.color}"><code id="embed-color-value">${state.embedDraft.color}</code></div></div>
        <div class="panel-header spaced-top"><div><h3>Fields</h3><p>Up to 25 fields in this preview.</p></div><button class="secondary-button compact" id="add-embed-field" type="button">${icon('plus', 15)} Add field</button></div>
        <div id="embed-fields"></div>
        <div class="panel-header spaced-top"><div><h3>Images and footer</h3><p>Image URLs must use Discord’s CDN in this dashboard.</p></div></div>
        <div class="field"><label for="embed-image">Image URL</label><input id="embed-image" name="image" type="url" placeholder="https://cdn.discordapp.com/…"></div>
        <div class="field"><label for="embed-thumbnail">Thumbnail URL</label><input id="embed-thumbnail" name="thumbnail" type="url" placeholder="https://cdn.discordapp.com/…"></div>
        <div class="field"><label for="embed-footer">Footer</label><input id="embed-footer" name="footer" maxlength="2048" value="${escapeHtml(state.embedDraft.footer)}"></div>
      </form>
      <section class="embed-preview-column"><div class="panel preview-panel"><div class="panel-header"><div><h3>Live preview</h3><p>Approximate Discord appearance.</p></div><span class="status-dot"></span></div><div class="discord-preview"><div class="discord-message"><span class="discord-avatar">H</span><div class="discord-message-body"><div class="discord-author">Herox <span class="bot-tag">BOT</span><small>Today at 12:00 PM</small></div><article class="discord-embed" id="discord-embed"><div class="embed-color" id="embed-color-bar"></div><div class="embed-content"><div class="embed-author" id="preview-author"></div><a class="embed-title" id="preview-title"></a><div class="embed-description" id="preview-description"></div><div class="embed-fields" id="preview-fields"></div><img class="embed-image" id="preview-image" alt="" hidden><img class="embed-thumbnail" id="preview-thumbnail" alt="" hidden><div class="embed-footer" id="preview-footer"></div></div></article></div></div></div></div>
        <div class="panel output-panel"><div class="panel-header"><div><h3>Discord JSON</h3><p>Copy this into your own bot or tooling.</p></div><button class="secondary-button compact" id="copy-embed-json" type="button">${icon('copy', 15)} Copy JSON</button></div><pre id="embed-json"></pre></div>
      </section>
    </div>`;
  renderEmbedFields();
  const form = content.querySelector('#embed-form');
  form.addEventListener('input', updateEmbedPreview);
  form.addEventListener('submit', event => event.preventDefault());
  content.querySelector('#add-embed-field').addEventListener('click', () => {
    if (state.embedFields.length >= 25) return;
    state.embedFields.push({ name: '', value: '', inline: false });
    renderEmbedFields();
    updateEmbedPreview();
  });
  content.querySelectorAll('[data-embed-preset]').forEach(button => button.addEventListener('click', () => {
    state.embedDraft = { ...EMBED_PRESETS[button.dataset.embedPreset] };
    form.elements.author.value = state.embedDraft.author || '';
    form.elements.title.value = state.embedDraft.title || '';
    form.elements.description.value = state.embedDraft.description || '';
    form.elements.color.value = state.embedDraft.color;
    form.elements.footer.value = state.embedDraft.footer || '';
    form.elements.titleUrl.value = '';
    form.elements.image.value = '';
    form.elements.thumbnail.value = '';
    updateEmbedPreview();
  }));
  content.querySelector('#copy-embed-json').addEventListener('click', () => copyText(app.querySelector('#embed-json').textContent));
  updateEmbedPreview();
}

function renderEmbedFields() {
  const target = app.querySelector('#embed-fields');
  if (!target) return;
  target.innerHTML = state.embedFields.map((field, index) => `<div class="embed-field-row" data-field-row="${index}"><div class="field"><label for="embed-field-name-${index}">Name</label><input id="embed-field-name-${index}" data-field-name="${index}" maxlength="256" value="${escapeHtml(field.name)}"></div><div class="field"><label for="embed-field-value-${index}">Value</label><textarea id="embed-field-value-${index}" data-field-value="${index}" rows="2" maxlength="1024">${escapeHtml(field.value)}</textarea></div><div class="embed-field-actions"><label class="checkbox-label"><input type="checkbox" data-field-inline="${index}" ${field.inline ? 'checked' : ''}> Inline</label><button class="icon-button small danger" type="button" data-remove-field="${index}" aria-label="Remove field">${icon('close', 15)}</button></div></div>`).join('');
  target.querySelectorAll('[data-remove-field]').forEach(button => button.addEventListener('click', () => {
    state.embedFields.splice(Number(button.dataset.removeField), 1);
    renderEmbedFields();
    updateEmbedPreview();
  }));
}

function updateEmbedPreview() {
  const form = app.querySelector('#embed-form');
  if (!form) return;
  const values = Object.fromEntries(new FormData(form));
  state.embedFields = state.embedFields.map((field, index) => ({
    ...field,
    name: form.querySelector(`[data-field-name="${index}"]`)?.value || '',
    value: form.querySelector(`[data-field-value="${index}"]`)?.value || '',
    inline: Boolean(form.querySelector(`[data-field-inline="${index}"]`)?.checked),
  }));
  app.querySelector('#preview-author').textContent = values.author || '';
  app.querySelector('#preview-author').hidden = !values.author;
  const title = app.querySelector('#preview-title');
  title.textContent = values.title || '';
  title.hidden = !values.title;
  if (values.titleUrl && /^https:\/\//i.test(values.titleUrl)) title.href = values.titleUrl;
  else title.removeAttribute('href');
  app.querySelector('#preview-description').textContent = values.description || '';
  app.querySelector('#preview-description').hidden = !values.description;
  app.querySelector('#embed-color-bar').style.backgroundColor = values.color;
  app.querySelector('#embed-color-value').textContent = values.color.toUpperCase();
  app.querySelector('#embed-description-count').textContent = String(values.description.length);
  const fieldsTarget = app.querySelector('#preview-fields');
  fieldsTarget.innerHTML = state.embedFields.filter(field => field.name || field.value).map(field => `<div class="discord-embed-field${field.inline ? ' inline' : ''}"><strong>${escapeHtml(field.name)}</strong><span>${escapeHtml(field.value)}</span></div>`).join('');
  for (const [key, input] of [['image', values.image], ['thumbnail', values.thumbnail]]) {
    const image = app.querySelector(`#preview-${key}`);
    const valid = /^https:\/\/cdn\.discordapp\.com\//i.test(input || '');
    image.hidden = !valid;
    if (valid) image.src = input;
    else image.removeAttribute('src');
  }
  app.querySelector('#preview-footer').textContent = values.footer || '';
  app.querySelector('#preview-footer').hidden = !values.footer;
  const embed = { color: Number.parseInt(values.color.slice(1), 16) };
  if (values.author) embed.author = { name: values.author };
  if (values.title) embed.title = { name: values.title };
  if (values.titleUrl && /^https:\/\//i.test(values.titleUrl)) embed.title.url = values.titleUrl;
  if (values.description) embed.description = values.description;
  const fields = state.embedFields.filter(field => field.name || field.value);
  if (fields.length) embed.fields = fields.map(field => ({ name: field.name, value: field.value, inline: field.inline }));
  if (/^https:\/\/cdn\.discordapp\.com\//i.test(values.image || '')) embed.image = { url: values.image };
  if (/^https:\/\/cdn\.discordapp\.com\//i.test(values.thumbnail || '')) embed.thumbnail = { url: values.thumbnail };
  if (values.footer) embed.footer = { text: values.footer };
  app.querySelector('#embed-json').textContent = JSON.stringify({ embeds: [embed] }, null, 2);
}

function renderVariables(content) {
  content.innerHTML = `${referenceHero('Template lab', 'Preview a member message <em>before you use it.</em>', 'An offline example tool. This preview is not connected to Herox settings and will not send or save a message.')}
    <div class="variables-layout"><section class="panel"><div class="panel-header"><div><h3>Example template</h3><p>Preview a sample message with a display-name placeholder.</p></div></div>
      <div class="field"><label for="sample-user">Sample display name</label><input id="sample-user" value="HeroxFan" maxlength="80"></div>
      <div class="field"><label for="room-template">Message template</label><input id="room-template" value="Welcome, {user}!" maxlength="500"><small>This preview tool replaces <code>{user}</code> only.</small></div>
      <div class="template-warning" id="template-warning" hidden></div>
    </section><section class="panel variable-preview"><div class="panel-header"><div><h3>Example output</h3><p>Local preview only.</p></div></div><div class="message-preview"><span class="template-icon">${icon('book', 22)}</span><div><strong id="room-preview">Welcome, HeroxFan!</strong><span>Example message</span></div></div><div class="preview-meta"><span>Characters <strong id="room-length">0</strong> / 500</span><span>Token replaced <strong id="token-count">0</strong></span></div></section></div>
    <section class="variable-reference"><div class="section-heading"><span class="eyebrow">Preview placeholder</span><h2>One simple replacement.</h2></div><div class="variable-card"><div class="card-top"><code>{user}</code><span class="pill pill-green">Preview only</span></div><h3>Sample display name</h3><p>Uses the name entered above. This does not imply that Herox commands support message templates.</p><button class="secondary-button compact" type="button" data-insert-token="{user}">${icon('plus', 15)} Insert token</button></div></section>`;
  const update = () => {
    const template = app.querySelector('#room-template').value;
    const user = app.querySelector('#sample-user').value || 'Member';
    const count = template.split('{user}').length - 1;
    const output = template.replaceAll('{user}', user).slice(0, 500);
    app.querySelector('#room-preview').textContent = output;
    app.querySelector('#room-length').textContent = String(output.length);
    app.querySelector('#token-count').textContent = String(count);
    const unknown = [...new Set(template.match(/\{[^}]+\}/g) || [])].filter(token => token !== '{user}');
    const warning = app.querySelector('#template-warning');
    warning.hidden = !unknown.length;
    warning.textContent = unknown.length ? `These tokens are not interpreted: ${unknown.join(', ')}` : '';
  };
  content.querySelector('#sample-user').addEventListener('input', update);
  content.querySelector('#room-template').addEventListener('input', update);
  content.querySelector('[data-insert-token]').addEventListener('click', () => {
    const input = content.querySelector('#room-template');
    input.value += input.value ? ' {user}' : '{user}';
    update();
    input.focus();
  });
  update();
}

function renderFaq(content) {
  content.innerHTML = `${referenceHero('Frequently asked questions', 'Good questions. <em>Clear answers.</em>', 'Find quick help with verification, moderation, community tools, account access, and dashboard safety.')}
    <label class="search-field faq-search">${icon('search', 17)}<input id="faq-search" type="search" placeholder="Search the FAQ" aria-label="Search FAQ"></label>
    <div class="faq-groups"><div id="faq-empty" hidden>${emptyState('No matching questions', 'Try a broader search term.')}</div>${FAQ_GROUPS.map((group, groupIndex) => `<section class="faq-group" data-faq-group><div class="faq-group-heading"><span>0${groupIndex + 1}</span><h2>${escapeHtml(group.title)}</h2></div><div class="faq-list">${group.items.map(item => `<details data-faq-item="${escapeHtml(`${item.q} ${item.a}`.toLowerCase())}"><summary>${escapeHtml(item.q)}${icon('plus', 17)}</summary><p>${escapeHtml(item.a)}</p></details>`).join('')}</div></section>`).join('')}</div>
    <section class="reference-cta"><div><span class="eyebrow">Still stuck?</span><h2>The docs go a little deeper.</h2><p>Walk through server setup, backups, themes, and account security.</p></div><a class="primary-button" href="/docs" data-route="docs">Read the docs ${icon('arrow', 16)}</a></section>`;
  content.querySelector('#faq-search').addEventListener('input', event => {
    const query = event.target.value.trim().toLowerCase();
    let visible = 0;
    content.querySelectorAll('[data-faq-item]').forEach(item => {
      item.hidden = !item.dataset.faqItem.includes(query);
      if (!item.hidden) visible += 1;
    });
    content.querySelectorAll('[data-faq-group]').forEach(group => {
      group.hidden = ![...group.querySelectorAll('[data-faq-item]')].some(item => !item.hidden);
    });
    content.querySelector('#faq-empty').hidden = visible > 0;
  });
}

function renderChangelog(content) {
  content.innerHTML = `${referenceHero('Changelog', 'What’s new in <em>Herox.</em>', 'Dashboard improvements, security work, and the community features that power your server.')}
    <div class="filter-chips" id="changelog-filters">${['All', 'Dashboard', 'Security', 'Bot'].map((filter, index) => `<button class="chip${index === 0 ? ' active' : ''}" type="button" data-changelog-filter="${filter}">${filter}</button>`).join('')}</div>
    <div class="changelog-list">${CHANGELOG.map(entry => `<article class="changelog-card" data-changelog-category="${entry.category}"><div class="changelog-meta"><span class="version-badge">${escapeHtml(entry.version)}</span><span class="pill">${escapeHtml(entry.category)}</span><time>${escapeHtml(entry.date)}</time></div><h2>${escapeHtml(entry.title)}</h2><p>${escapeHtml(entry.summary)}</p><ul>${entry.changes.map(change => `<li>${icon('check', 15)}<span>${escapeHtml(change)}</span></li>`).join('')}</ul></article>`).join('')}</div>`;
  content.querySelectorAll('[data-changelog-filter]').forEach(button => button.addEventListener('click', () => {
    content.querySelectorAll('[data-changelog-filter]').forEach(item => item.classList.toggle('active', item === button));
    const filter = button.dataset.changelogFilter;
    content.querySelectorAll('[data-changelog-category]').forEach(card => {
      card.hidden = filter !== 'All' && card.dataset.changelogCategory !== filter;
    });
  }));
}

function renderPrivacy(content) {
  content.innerHTML = `${referenceHero('Privacy', 'Clear data practices. <em>No surprises.</em>', 'What the dashboard stores, what it does not collect, and how long records are kept.')}
    <div class="privacy-layout"><aside class="privacy-summary panel"><span class="eyebrow">At a glance</span><h3>No IP address storage</h3><p>Authentication uses Discord and hashed session tokens. Server access is checked against current Discord permissions.</p><span class="pill pill-green">90-day audit retention</span></aside><article class="privacy-article">${PRIVACY_SECTIONS.map((section, index) => `<section><span>0${index + 1}</span><div><h2>${escapeHtml(section.title)}</h2><p>${escapeHtml(section.body)}</p></div></section>`).join('')}<p class="privacy-updated">Last updated November 23, 2026.</p></article></div>`;
}

async function renderStatus(content) {
  content.innerHTML = `${referenceHero('System status', 'A quick look at <em>the gateway.</em>', 'Live, non-sensitive health information from the dashboard process and Discord client.')}<div id="status-results"><div class="loader">Checking status…</div></div>`;
  const load = async () => {
    const target = content.querySelector('#status-results');
    setBusy(content.querySelector('[data-refresh-status]'), true, 'Refreshing…');
    try {
      const health = await api('/api/health');
      const operational = health.status === 'operational';
      target.innerHTML = `<section class="status-hero panel"><span class="status-orb ${operational ? 'online' : 'warning'}"></span><div><span class="eyebrow">Current status</span><h2>${operational ? 'All systems operational' : 'Dashboard is starting'}</h2><p>${operational ? 'The Discord client is ready and accepting dashboard requests.' : 'The dashboard process is reachable, but the Discord client is not ready yet.'}</p></div><button class="secondary-button compact" type="button" data-refresh-status>${icon('refresh', 15)} Refresh</button></section><div class="card-grid status-grid">${statusCard('Connected servers', formatNumber(health.guilds), 'Bot guild cache', 'server')}${statusCard('Gateway latency', health.latency === null ? '—' : `${health.latency} ms`, 'Discord websocket', 'activity')}${statusCard('Process uptime', formatDuration(health.uptime), 'Since startup', 'clock')}${statusCard('Version', health.version, 'Dashboard release', 'code')}</div>`;
      target.querySelector('[data-refresh-status]').addEventListener('click', load);
    } catch (error) {
      target.innerHTML = errorPanel(error);
      target.querySelector('[data-retry]')?.addEventListener('click', load);
    }
  };
  await load();
}

function statusCard(label, value, note, iconName) {
  return `<article class="stat-card"><div class="stat-top"><span class="stat-label">${escapeHtml(label)}</span><span class="stat-icon">${icon(iconName, 17)}</span></div><strong class="stat-value">${escapeHtml(value)}</strong><div class="stat-note">${escapeHtml(note)}</div></article>`;
}

function renderReactions(content) {
  content.innerHTML = `${referenceHero('Reaction gallery', 'A little personality for <em>your dashboard.</em>', 'The local Herox reaction set used throughout the interface.')}
    <div class="reaction-grid">${REACTIONS.map(reaction => `<figure class="reaction-card"><img src="/assets/herox/${reaction.file}" alt="${escapeHtml(reaction.name)} Herox reaction" loading="lazy"><figcaption><h3>${escapeHtml(reaction.name)}</h3><p>${escapeHtml(reaction.caption)}</p><a href="/assets/herox/${reaction.file}" download="${reaction.file}">${icon('download', 15)} Download</a></figcaption></figure>`).join('')}</div>`;
}
