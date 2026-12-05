import { state, writeStorage } from './state.js';
import {
  api, avatarUrl, emptyState, errorPanel, escapeHtml, formatDate, formatNumber, icon, notify,
  optionLabel, pageHeading, setBusy, statCard,
} from './core.js';

const app = document.querySelector('#app');
let commandSearch = '';
let commandCategory = 'all';

const SETTING_GROUPS = [
  {
    title: 'Verification',
    description: 'Configure verified and unverified roles, trusted verification staff, and verification logs.',
    icon: 'check',
    fields: [
      { key: 'verifiedRoleId', label: 'Verified role', type: 'select', source: 'roles' },
      { key: 'verifiedFemaleRoleId', label: 'Verified female role', type: 'select', source: 'roles' },
      { key: 'verificatorRoleIds', label: 'Verification staff roles', type: 'multiselect', source: 'roles' },
      { key: 'unverifiedRoleIds', label: 'Unverified roles', type: 'multiselect', source: 'roles' },
      { key: 'verifyLogChannelId', label: 'Verification log channel', type: 'select', source: 'textChannels' },
    ],
  },
  {
    title: 'Jail and moderation',
    description: 'Set the jail role, trusted jailers, and jail logs. Configure per-action moderation logs below.',
    icon: 'shield',
    fields: [
      { key: 'jailRoleId', label: 'Jail role', type: 'select', source: 'roles' },
      { key: 'jailerRoleIds', label: 'Jailer roles', type: 'multiselect', source: 'roles' },
      { key: 'jailLogChannelId', label: 'Jail log channel', type: 'select', source: 'textChannels' },
      { key: 'moderationLogChannels', label: 'Moderation event channels', type: 'logChannels' },
    ],
  },
  {
    title: 'Security',
    description: 'Enable Herox protections for bots, malicious links, abuse, and webhook changes.',
    icon: 'shield',
    fields: [
      { key: 'antiBots', label: 'Block unauthorized bots', type: 'boolean', hint: 'Remove bots when bot protection is enabled.' },
      { key: 'antiLinks', label: 'Block unsafe links', type: 'boolean', hint: 'Enable Herox link protection for this server.' },
      { key: 'antiAbuse', label: 'Anti-abuse protection', type: 'boolean' },
      { key: 'antiWebhook', label: 'Webhook protection', type: 'boolean' },
    ],
  },
  {
    title: 'Community setup',
    description: 'Manage onboarding roles, invite tracking, applications, tickets, and member counters.',
    icon: 'users',
    fields: [
      { key: 'autoroleIds', label: 'Automatic member roles', type: 'multiselect', source: 'roles' },
      { key: 'inviteLogChannelId', label: 'Invite log channel', type: 'select', source: 'textChannels' },
      { key: 'jointrackLogChannelId', label: 'Join tracker log channel', type: 'select', source: 'textChannels' },
      { key: 'ticketCategoryId', label: 'Ticket category', type: 'select', source: 'categories' },
      { key: 'ticketPanelChannelId', label: 'Ticket panel channel', type: 'select', source: 'textChannels' },
      { key: 'ticketSupportRoleIds', label: 'Ticket support roles', type: 'multiselect', source: 'roles' },
      { key: 'applicationPanelChannelId', label: 'Application panel channel', type: 'select', source: 'textChannels' },
      { key: 'applicationReviewChannelId', label: 'Application review channel', type: 'select', source: 'textChannels' },
      { key: 'memberCounterChannelId', label: 'Member counter channel', type: 'select', source: 'voiceChannels' },
      { key: 'voiceCounterChannelId', label: 'Voice counter channel', type: 'select', source: 'voiceChannels' },
    ],
  },
  {
    title: 'Appearance',
    description: 'Set the accent color used on new Herox reply cards in this server.',
    icon: 'palette',
    fields: [
      { key: 'responseAccent', label: 'Bot reply accent', type: 'color' },
    ],
  },
];

export async function loadGuild() {
  if (!state.guildId) {
    state.guild = null;
    return;
  }
  state.guild = await api(`/api/guilds/${encodeURIComponent(state.guildId)}`);
}

export async function renderOverview(content) {
  if (!state.guild) return renderNoGuild(content);
  const { guild, config, options, stats } = state.guild;
  const checks = [
    { label: 'Verified role', ready: Boolean(config.verifiedRoleId), detail: optionLabel(options.roles, config.verifiedRoleId) },
    { label: 'Jail role', ready: Boolean(config.jailRoleId), detail: optionLabel(options.roles, config.jailRoleId) },
    { label: 'Invite logging', ready: Boolean(config.inviteLogChannelId), detail: optionLabel(options.textChannels, config.inviteLogChannelId) },
    { label: 'Ticket panel', ready: Boolean(config.ticketPanelChannelId), detail: optionLabel(options.textChannels, config.ticketPanelChannelId) },
  ];
  const readyCount = checks.filter(check => check.ready).length;
  let recent = [];
  try {
    recent = (await api(`/api/guilds/${guild.id}/audit`)).logs.slice(0, 5);
  } catch {
    // The overview remains useful when audit history cannot be loaded.
  }
  content.innerHTML = `
    <section class="workspace-hero"><div class="workspace-hero-copy"><span class="eyebrow">Server workspace</span><h1>${escapeHtml(guild.name)}</h1><p>Your Herox community tools, at a glance. Setup is ${readyCount === checks.length ? 'complete' : `${Math.round(readyCount / checks.length * 100)}% ready`}.</p><div class="hero-actions"><button class="primary-button" type="button" data-open-page="settings">${icon('settings', 16)} Manage setup</button><button class="secondary-button" type="button" data-open-page="commands">${icon('terminal', 16)} Browse commands</button></div></div><div class="workspace-emblem">${guild.icon ? `<img src="${escapeHtml(guild.icon)}" alt="">` : `<span>${escapeHtml(guild.name.charAt(0))}</span>`}</div></section>
    <div class="card-grid">${statCard('Server members', formatNumber(guild.memberCount), guild.name, 'users')}${statCard('Configured features', stats.configuredFeatures, 'Community destinations set', 'settings')}${statCard('Security protections', stats.enabledSecurityFeatures, 'Enabled for this server', 'shield')}${statCard('Members jailed', stats.jailedMembers, 'Currently tracked', 'lock')}</div>
    <div class="overview-grid"><section class="panel"><div class="panel-header"><div><h3>Setup health</h3><p>${readyCount} of ${checks.length} core destinations configured.</p></div><span class="pill ${readyCount === checks.length ? 'pill-green' : ''}">${readyCount}/${checks.length}</span></div><div class="setup-list">${checks.map(check => `<div class="setup-row"><span class="setup-check ${check.ready ? 'ready' : ''}">${icon(check.ready ? 'check' : 'close', 14)}</span><div><strong>${escapeHtml(check.label)}</strong><span>${escapeHtml(check.detail)}</span></div></div>`).join('')}</div></section>
      <section class="panel"><div class="panel-header"><div><h3>Recent activity</h3><p>Latest dashboard events for this server.</p></div><button class="text-button" type="button" data-open-page="audit">View audit ${icon('arrow', 14)}</button></div>${recent.length ? `<div class="activity-list">${recent.map(log => `<div class="activity-row"><span class="activity-icon">${icon('clock', 15)}</span><div><strong>${escapeHtml(log.actor_name)}</strong><span>${escapeHtml(log.action.replaceAll('.', ' '))}</span></div><time>${escapeHtml(formatDate(log.created_at))}</time></div>`).join('')}</div>` : emptyState('No activity yet', 'Dashboard changes will appear here.')}</section></div>
    <section class="quick-actions"><button type="button" data-open-page="settings"><span>${icon('settings', 20)}</span><strong>Server setup</strong><small>Channels, roles, and safety</small></button><button type="button" data-open-page="backups"><span>${icon('archive', 20)}</span><strong>Backups & emojis</strong><small>Export, restore, and copy</small></button><button type="button" data-open-page="members"><span>${icon('users', 20)}</span><strong>Members</strong><small>Search server members</small></button><button type="button" data-open-page="faq"><span>${icon('book', 20)}</span><strong>Reference library</strong><small>Docs, FAQ, and tools</small></button></section>`;
  content.querySelectorAll('[data-open-page]').forEach(button => button.addEventListener('click', () => window.dispatchEvent(new CustomEvent('dashboard:navigate', { detail: { page: button.dataset.openPage } }))));
}

export async function renderSettings(content) {
  if (!state.guildId) return renderNoGuild(content);
  const config = state.guild.config;
  content.innerHTML = `${pageHeading('Server setup', 'Choose valid channels and roles for this server. Only changed fields are saved.', state.guild.guild.name)}
    <form id="settings-form">${SETTING_GROUPS.map(group => `<section class="panel settings-section"><div class="panel-header"><div class="panel-title-with-icon"><span>${icon(group.icon, 19)}</span><div><h3>${escapeHtml(group.title)}</h3><p>${escapeHtml(group.description)}</p></div></div></div><div class="settings-grid">${group.fields.map(field => renderSettingField(field, config, state.guild.options)).join('')}</div></section>`).join('')}<div class="sticky-actions"><span class="hint">${icon('shield', 15)} Changes are validated and recorded in the audit log.</span><button class="primary-button" type="submit">${icon('check', 16)} Save changes</button></div></form>`;
  const form = content.querySelector('#settings-form');
  form.querySelectorAll('[name]').forEach(input => {
    input.addEventListener('input', () => { input.dataset.dirty = 'true'; });
    input.addEventListener('change', () => { input.dataset.dirty = 'true'; });
  });
  form.addEventListener('submit', saveSettings);
}

function renderSettingField(field, config, options) {
  const value = config[field.key];
  const id = `setting-${field.key}`;
  const hint = field.hint ? `<small>${escapeHtml(field.hint)}</small>` : '';
  if (field.type === 'logChannels') {
    const channels = config.moderationLogChannels || {};
    const groups = options.logCategories || [];
    return `<div class="field wide"><label>${escapeHtml(field.label)}</label><small>Choose a channel for each event. Clearing an event channel turns that event's dashboard logging off.</small><div class="settings-grid">${groups.flatMap(group => group.actions.map(action => {
      const selected = channels[action] || '';
      const missing = selected && !options.textChannels.some(channel => channel.id === selected);
      const missingOption = missing ? `<option value="${escapeHtml(selected)}" selected>Missing channel · ${escapeHtml(selected)}</option>` : '';
      const channelOptions = options.textChannels.map(channel => `<option value="${escapeHtml(channel.id)}" ${selected === channel.id ? 'selected' : ''}>${escapeHtml(channel.name)}</option>`).join('');
      return `<div class="field"><label for="${id}-${escapeHtml(action)}">${escapeHtml(group.label)} · ${escapeHtml(action)}</label><select id="${id}-${escapeHtml(action)}" name="${field.key}.${escapeHtml(action)}" data-setting-key="${field.key}" data-log-action="${escapeHtml(action)}"><option value="" ${!selected ? 'selected' : ''}>Not configured</option>${missingOption}${channelOptions}</select></div>`;
    })).join('')}</div></div>`;
  }
  if (field.type === 'boolean') {
    return `<div class="field toggle-field"><div><label for="${id}">${escapeHtml(field.label)}</label>${hint}</div><label class="switch"><input id="${id}" name="${field.key}" type="checkbox" ${value !== false ? 'checked' : ''}><span></span><span class="visually-hidden">${escapeHtml(field.label)}</span></label></div>`;
  }
  if (field.type === 'select' || field.type === 'multiselect') {
    const choices = options[field.source] || [];
    const missing = field.type === 'select' && value && !choices.some(choice => choice.id === value);
    const missingOption = missing ? `<option value="${escapeHtml(value)}" selected>Missing destination · ${escapeHtml(value)}</option>` : '';
    const optionHtml = choices.map(choice => {
      const selected = field.type === 'multiselect' ? Array.isArray(value) && value.includes(choice.id) : value === choice.id;
      return `<option value="${escapeHtml(choice.id)}" ${selected ? 'selected' : ''}>${escapeHtml(choice.name)}</option>`;
    }).join('');
    const emptyOption = field.type === 'select' ? `<option value="" ${!value ? 'selected' : ''}>Not configured</option>` : '';
    return `<div class="field"><label for="${id}">${escapeHtml(field.label)}</label><select id="${id}" name="${field.key}" ${field.type === 'multiselect' ? 'multiple size="4"' : ''}>${emptyOption}${missingOption}${optionHtml}</select>${field.type === 'multiselect' ? '<small>Hold Ctrl or Cmd to select multiple roles.</small>' : hint}</div>`;
  }
  const shown = field.type === 'list' ? (Array.isArray(value) ? value : []).join(', ') : value ?? '';
  return `<div class="field"><label for="${id}">${escapeHtml(field.label)}</label><input id="${id}" name="${field.key}" type="${field.type}" value="${escapeHtml(shown)}" ${field.min !== undefined ? `min="${field.min}" max="${field.max}"` : ''} ${field.maxLength ? `maxlength="${field.maxLength}"` : ''}>${hint}</div>`;
}

async function saveSettings(event) {
  event.preventDefault();
  const formElement = event.currentTarget;
  const button = formElement.querySelector('button[type="submit"]');
  const settings = {};
  for (const group of SETTING_GROUPS) {
    for (const field of group.fields) {
      if (field.type === 'logChannels') {
        const changedChannels = [...formElement.querySelectorAll(`[data-setting-key="${field.key}"][data-dirty="true"]`)];
        if (changedChannels.length) {
          settings[field.key] = Object.fromEntries(changedChannels.map(input => [input.dataset.logAction, input.value || null]));
        }
        continue;
      }
      const input = formElement.elements.namedItem(field.key);
      if (input?.dataset.dirty !== 'true') continue;
      if (field.type === 'boolean') settings[field.key] = input.checked;
      else if (field.type === 'number') settings[field.key] = Number(input.value);
      else if (field.type === 'multiselect') settings[field.key] = [...input.selectedOptions].map(option => option.value);
      else if (field.type === 'list') settings[field.key] = input.value.split(',').map(item => item.trim()).filter(Boolean);
      else if (field.type === 'select') settings[field.key] = input.value || null;
      else {
        if (!input.value.trim()) {
          notify(`${field.label} cannot be empty.`, true);
          input.focus();
          return;
        }
        settings[field.key] = input.value.trim();
      }
    }
  }
  if (!Object.keys(settings).length) {
    notify('There are no changes to save.');
    return;
  }
  setBusy(button, true, 'Saving…');
  let result;
  try {
    result = await api(`/api/guilds/${state.guildId}/settings`, { method: 'PATCH', body: JSON.stringify({ settings }) });
  } catch (error) {
    notify(error.message, true);
    setBusy(button, false);
    return;
  }
  const warnings = result.warnings || [];
  notify(warnings.length ? `Server setup saved. ${warnings.join(' ')}` : 'Server setup saved.', Boolean(warnings.length));
  try {
    await loadGuild();
    await renderSettings(app.querySelector('#page-content'));
  } catch (error) {
    notify('Settings were saved, but the page could not refresh.', true);
    setBusy(button, false);
  }
}

export async function renderCommands(content) {
  if (!state.guildId) return renderNoGuild(content);
  state.commandData = await api(`/api/guilds/${state.guildId}/commands`);
  content.innerHTML = `${pageHeading('Commands and aliases', 'Search, toggle, and alias commands for this server.', state.guild?.guild.name)}
    <section class="panel"><div class="panel-header"><div><h3>Server prefix</h3><p>Changes the prefix used by Herox prefix commands in this server.</p></div></div><form class="inline-form" id="guild-prefix-form"><div class="field"><label for="guild-prefix">Prefix (up to 5 characters)</label><input id="guild-prefix" name="prefix" maxlength="5" value="${escapeHtml(state.commandData.prefix)}" required></div><button class="primary-button" type="submit">Save prefix</button></form></section>
    <section class="panel prefix-panel"><div class="panel-title-with-icon"><span>${icon('terminal', 20)}</span><div><h3>No-prefix mode</h3><p>Allow command names without the <code>${escapeHtml(state.commandData.prefix)}</code> prefix.</p></div></div><label class="switch"><input id="toggle-no-prefix" type="checkbox" ${state.commandData.noPrefix ? 'checked' : ''}><span></span><span class="visually-hidden">Toggle no-prefix mode</span></label></section>
    <section class="panel"><div class="panel-header"><div><h3>Custom aliases</h3><p>Shortcuts for existing commands. Built-in names are reserved.</p></div></div><form class="inline-form" id="alias-form"><div class="field"><label for="alias-name">Alias</label><input id="alias-name" name="alias" maxlength="24" placeholder="quicklock" required pattern="[a-zA-Z0-9_-]+"></div>    <div class="field"><label for="alias-target">Target prefix command</label><select id="alias-target" name="target">${state.commandData.commands.filter(command => command.prefix).map(command => `<option value="${escapeHtml(command.name)}">${escapeHtml(command.name)}</option>`).join('')}</select></div><button class="primary-button" type="submit">Add alias</button></form>${Object.entries(state.commandData.aliases).length
      ? `<div class="alias-list">${Object.entries(state.commandData.aliases).map(([alias, target]) => `<span><code>${escapeHtml(alias)}</code> → <code>${escapeHtml(target)}</code><button class="text-button" type="button" data-delete-alias="${escapeHtml(alias)}">Remove</button></span>`).join('')}</div>`
      : '<p class="muted">No custom aliases yet.</p>'}</section>
    <section class="reference-toolbar"><label class="search-field">${icon('search', 17)}<input id="server-command-search" type="search" placeholder="Search commands" value="${escapeHtml(commandSearch)}" aria-label="Search server commands"></label><select id="server-command-category" aria-label="Filter commands"><option value="all">All categories</option>${[...new Set(state.commandData.commands.map(command => command.category))].sort().map(category => `<option value="${escapeHtml(category)}" ${commandCategory === category ? 'selected' : ''}>${escapeHtml(category)}</option>`).join('')}</select></section><div id="server-command-results"></div>`;
  content.querySelector('#toggle-no-prefix').addEventListener('change', event => saveNoPrefix(event.target.checked, event.target));
  content.querySelector('#guild-prefix-form').addEventListener('submit', saveGuildPrefix);
  content.querySelector('#alias-form').addEventListener('submit', addAlias);
  content.querySelectorAll('[data-delete-alias]').forEach(button => button.addEventListener('click', () => deleteAlias(button.dataset.deleteAlias)));
  content.querySelector('#server-command-search').addEventListener('input', event => {
    commandSearch = event.target.value;
    renderServerCommands();
  });
  content.querySelector('#server-command-category').addEventListener('change', event => {
    commandCategory = event.target.value;
    renderServerCommands();
  });
  renderServerCommands();
}

function renderServerCommands() {
  const target = app.querySelector('#server-command-results');
  if (!target || !state.commandData) return;
  const query = commandSearch.trim().toLowerCase();
  const commands = state.commandData.commands.filter(command => {
    const matches = `${command.name} ${command.description} ${command.aliases.join(' ')}`.toLowerCase().includes(query);
    return matches && (commandCategory === 'all' || command.category === commandCategory);
  });
  const groups = new Map();
  for (const command of commands) {
    if (!groups.has(command.category)) groups.set(command.category, []);
    groups.get(command.category).push(command);
  }
  target.innerHTML = commands.length ? [...groups].map(([category, items]) => `<section class="panel command-group"><div class="panel-header"><div><h3>${escapeHtml(category)} commands</h3><p>${items.length} available</p></div></div><div class="command-list">${items.map(command => {
    const disabled = state.commandData.disabled.includes(command.name);
    const invocation = command.prefix ? `${state.commandData.prefix || state.prefix}${command.name}` : command.usage;
    const commandTypes = [command.prefix ? 'Prefix' : '', command.slash ? 'Slash' : ''].filter(Boolean).join(' · ');
    return `<div class="command-row"><div><strong>${escapeHtml(invocation)}</strong><small>${escapeHtml(command.description)}${commandTypes ? ` · ${escapeHtml(commandTypes)}` : ''}${command.aliases.length ? ` · ${escapeHtml(command.aliases.join(', '))}` : ''}</small></div><div class="command-tools"><span class="pill ${disabled ? 'pill-red' : 'pill-green'}">${disabled ? 'Disabled' : 'Enabled'}</span><label class="switch"><input type="checkbox" data-toggle-command="${escapeHtml(command.name)}" ${disabled ? '' : 'checked'}><span></span><span class="visually-hidden">Toggle ${escapeHtml(command.name)}</span></label></div></div>`;
  }).join('')}</div></section>`).join('') : emptyState('No matching commands', 'Try another search or category.');
  target.querySelectorAll('[data-toggle-command]').forEach(input => input.addEventListener('change', () => toggleCommand(input.dataset.toggleCommand, !input.checked, input)));
}

async function saveGuildPrefix(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  setBusy(button, true, 'Saving…');
  try {
    const result = await api(`/api/guilds/${state.guildId}/prefix`, {
      method: 'PATCH',
      body: JSON.stringify({ prefix: form.elements.prefix.value }),
    });
    state.commandData.prefix = result.prefix;
    notify('Server prefix updated.');
    await renderCommands(app.querySelector('#page-content'));
  } catch (error) {
    notify(error.message, true);
    setBusy(button, false);
  }
}

async function saveNoPrefix(noPrefix, input) {
  input.disabled = true;
  try {
    await api(`/api/guilds/${state.guildId}/settings`, { method: 'PATCH', body: JSON.stringify({ settings: { noPrefix } }) });
    state.commandData.noPrefix = noPrefix;
    notify('Prefix setting updated.');
  } catch (error) {
    input.checked = !noPrefix;
    notify(error.message, true);
  } finally {
    input.disabled = false;
  }
}

async function toggleCommand(name, disabled, input) {
  input.disabled = true;
  try {
    await api(`/api/guilds/${state.guildId}/commands`, { method: 'PATCH', body: JSON.stringify({ name, disabled }) });
    state.commandData.disabled = disabled ? [...new Set([...state.commandData.disabled, name])] : state.commandData.disabled.filter(item => item !== name);
    notify(`${name} ${disabled ? 'disabled' : 'enabled'}.`);
    renderServerCommands();
  } catch (error) {
    input.checked = !disabled;
    input.disabled = false;
    notify(error.message, true);
  }
}

async function addAlias(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  setBusy(button, true, 'Adding…');
  try {
    await api(`/api/guilds/${state.guildId}/aliases`, { method: 'PUT', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    notify('Alias added.');
    await renderCommands(app.querySelector('#page-content'));
  } catch (error) {
    notify(error.message, true);
    setBusy(button, false);
  }
}

async function deleteAlias(alias) {
  try {
    await api(`/api/guilds/${state.guildId}/aliases/${encodeURIComponent(alias)}`, { method: 'DELETE' });
    notify('Alias removed.');
    await renderCommands(app.querySelector('#page-content'));
  } catch (error) {
    notify(error.message, true);
  }
}

export async function renderMembers(content) {
  if (!state.guildId) return renderNoGuild(content);
  const query = new URLSearchParams({ limit: '50' });
  if (state.memberAfter) query.set('after', state.memberAfter);
  if (state.memberSearch) query.set('search', state.memberSearch);
  const result = await api(`/api/guilds/${state.guildId}/members?${query}`);
  state.memberNext = result.next;
  content.innerHTML = `${pageHeading('Server members', 'Search and browse members. Visible only to current server administrators.', state.guild?.guild.name)}
    <section class="panel"><div class="panel-header"><div><h3>${escapeHtml(state.guild?.guild.name || 'Server')} members</h3><p>${state.memberSearch ? `Search results for “${escapeHtml(state.memberSearch)}”` : 'Up to 50 members per page.'}</p></div></div><form class="inline-form member-search" id="member-search-form"><div class="field"><label for="member-search">Find a member</label><input id="member-search" name="search" value="${escapeHtml(state.memberSearch)}" placeholder="Username or display name" maxlength="100"></div><button class="primary-button" type="submit">${icon('search', 16)} Search</button>${state.memberSearch ? '<button class="secondary-button" type="button" id="clear-member-search">Clear</button>' : ''}</form>
      ${result.members.length ? `<div class="table-wrap spaced-top"><table><thead><tr><th>Member</th><th>Discord ID</th><th>Roles</th><th>Access</th></tr></thead><tbody>${result.members.map(member => `<tr><td><div class="table-main"><img class="avatar" src="${escapeHtml(member.avatar)}" alt="" loading="lazy"><span>${escapeHtml(member.displayName)}${member.bot ? ' <span class="pill">Bot</span>' : ''}</span></div></td><td><code>${escapeHtml(member.id)}</code></td><td><div class="member-roles">${member.roles.length ? member.roles.map(role => `<span class="pill">${escapeHtml(role)}</span>`).join('') : '<span class="muted">No roles</span>'}</div></td><td>${member.administrator ? '<span class="pill pill-green">Administrator</span>' : '<span class="pill">Member</span>'}</td></tr>`).join('')}</tbody></table></div>` : emptyState('No members found', 'Try a different search or page.')}
      <div class="pagination"><button class="secondary-button compact" type="button" id="previous-members" ${state.memberHistory.length && !state.memberSearch ? '' : 'disabled'}>← Previous</button><span>${state.memberSearch ? 'Discord member search' : 'Discord member list'}</span><button class="secondary-button compact" type="button" id="next-members" ${state.memberNext ? '' : 'disabled'}>Next →</button></div></section>`;
  content.querySelector('#member-search-form').addEventListener('submit', event => {
    event.preventDefault();
    state.memberSearch = content.querySelector('#member-search').value.trim();
    state.memberAfter = '';
    state.memberHistory = [];
    reloadMembers(content);
  });
  content.querySelector('#clear-member-search')?.addEventListener('click', () => {
    state.memberSearch = '';
    state.memberAfter = '';
    state.memberHistory = [];
    reloadMembers(content);
  });
  content.querySelector('#previous-members').addEventListener('click', () => {
    state.memberAfter = state.memberHistory.pop() || '';
    reloadMembers(content);
  });
  content.querySelector('#next-members').addEventListener('click', () => {
    if (!state.memberNext) return;
    state.memberHistory.push(state.memberAfter);
    state.memberAfter = state.memberNext;
    reloadMembers(content);
  });
}

async function reloadMembers(content) {
  content.innerHTML = '<div class="loader">Loading members…</div>';
  try {
    await renderMembers(content);
  } catch (error) {
    content.innerHTML = errorPanel(error);
    content.querySelector('[data-retry]')?.addEventListener('click', () => reloadMembers(content));
  }
}

export async function renderAudit(content, global = false) {
  if (!global && !state.guildId) return renderNoGuild(content);
  const result = await api(global ? '/api/admin/audit' : `/api/guilds/${state.guildId}/audit`);
  content.innerHTML = `${pageHeading(global ? 'Global audit log' : 'Server audit log', 'Dashboard changes and command usage are retained for 90 days.', global ? 'Bot administration' : state.guild?.guild.name)}
    <section class="panel"><div class="panel-header"><div><h3>Recent activity</h3><p>${result.logs.length} latest events</p></div><label class="search-field compact-search">${icon('search', 15)}<input id="audit-search" type="search" placeholder="Filter events" aria-label="Filter audit events"></label></div>${result.logs.length ? `<div class="table-wrap"><table><thead><tr><th>Time</th><th>Actor</th><th>Event</th><th>Server</th><th>Details</th></tr></thead><tbody>${result.logs.map(log => `<tr data-audit-row="${escapeHtml(`${log.actor_name} ${log.action} ${log.guild_id || ''} ${JSON.stringify(log.details)}`.toLowerCase())}"><td>${escapeHtml(formatDate(log.created_at))}</td><td><div class="table-main"><span>${escapeHtml(log.actor_name)}</span></div><small class="muted">${escapeHtml(log.actor_id)}</small></td><td><span class="pill">${escapeHtml(log.action)}</span></td><td>${log.guild_id ? `<code>${escapeHtml(log.guild_id)}</code>` : '<span class="muted">Global</span>'}</td><td><code>${escapeHtml(JSON.stringify(log.details))}</code></td></tr>`).join('')}</tbody></table></div>` : emptyState('No dashboard activity yet', 'Changes and command usage will appear here.')}</section>`;
  content.querySelector('#audit-search').addEventListener('input', event => {
    const query = event.target.value.trim().toLowerCase();
    content.querySelectorAll('[data-audit-row]').forEach(row => { row.hidden = !row.dataset.auditRow.includes(query); });
  });
}

export async function renderBackups(content) {
  if (!state.guild) return renderNoGuild(content);
  const targets = state.guilds.filter(guild => guild.id !== state.guildId);
  content.innerHTML = `${pageHeading('Backups & emojis', 'Export settings, restore validated backups, or copy missing custom emojis.', state.guild.guild.name)}
    <div class="settings-grid"><section class="panel tool-panel"><span class="tool-icon">${icon('archive', 22)}</span><h3>Server settings backup</h3><p>Includes Herox verification, jail, security, community, logging, command, and alias settings. It does not include Discord messages, members, channels, or roles.</p><button class="primary-button" type="button" id="export-backup">${icon('download', 16)} Download backup</button><div class="field spaced-top"><label for="import-backup">Restore from a backup file</label><input id="import-backup" type="file" accept="application/json,.json"></div><button class="secondary-button" type="button" id="restore-backup">Restore settings</button></section>
      <section class="panel tool-panel"><span class="tool-icon">${icon('smile', 22)}</span><h3>Copy custom emojis</h3><p>You must administer both servers. Herox needs Manage Expressions in the target. Existing names are skipped.</p><div class="field"><label for="emoji-target">Target server</label><select id="emoji-target">${targets.map(guild => `<option value="${escapeHtml(guild.id)}">${escapeHtml(guild.name)}</option>`).join('') || '<option value="">No other administrator servers</option>'}</select></div><button class="primary-button" type="button" id="copy-emojis" ${targets.length ? '' : 'disabled'}>Copy missing emojis</button><div class="result-list" id="emoji-result" aria-live="polite"></div></section></div>
    <section class="notice spaced-top">${icon('shield', 17)} Restores validate channels, roles, members, commands, and aliases against the selected server before applying changes.</section>`;
  content.querySelector('#export-backup').addEventListener('click', downloadGuildBackup);
  content.querySelector('#restore-backup').addEventListener('click', restoreGuildBackup);
  content.querySelector('#copy-emojis').addEventListener('click', copyGuildEmojis);
}

async function downloadGuildBackup() {
  try {
    const backup = await api(`/api/guilds/${state.guildId}/backup`);
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `herox-${state.guildId}-backup.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Backup downloaded.');
  } catch (error) {
    notify(error.message, true);
  }
}

async function restoreGuildBackup() {
  const file = app.querySelector('#import-backup')?.files?.[0];
  if (!file) return notify('Choose a backup file first.', true);
  if (file.size > 1024 * 1024) return notify('Backup files must be smaller than 1 MB.', true);
  if (!window.confirm('Restore these settings? Matching server settings will be overwritten.')) return;
  const button = app.querySelector('#restore-backup');
  setBusy(button, true, 'Restoring…');
  try {
    const backup = JSON.parse(await file.text());
    const result = await api(`/api/guilds/${state.guildId}/backup`, { method: 'POST', body: JSON.stringify(backup) });
    await loadGuild();
    notify(`Restored ${result.restored} settings.`);
  } catch (error) {
    notify(error instanceof SyntaxError ? 'The selected file is not valid JSON.' : error.message, true);
    setBusy(button, false);
  }
}

async function copyGuildEmojis() {
  const targetGuildId = app.querySelector('#emoji-target')?.value;
  if (!targetGuildId) return notify('Choose a target server.', true);
  const button = app.querySelector('#copy-emojis');
  const resultElement = app.querySelector('#emoji-result');
  setBusy(button, true, 'Copying…');
  resultElement.textContent = 'Copying missing emojis. This may take a little while.';
  try {
    const result = await api(`/api/guilds/${state.guildId}/emojis/copy`, { method: 'POST', body: JSON.stringify({ targetGuildId }) });
    resultElement.textContent = `Copied ${result.copied.length}; skipped ${result.skipped.length}; failed ${result.failed.length}.${result.failed.length ? ` ${result.failed.map(item => `${item.name}: ${item.reason}`).join(' · ')}` : ''}`;
    notify('Emoji copy finished.');
  } catch (error) {
    resultElement.textContent = error.message;
    notify(error.message, true);
  } finally {
    setBusy(button, false);
  }
}

export async function renderAccount(content) {
  content.innerHTML = `${pageHeading('Account security', 'Discord OAuth is your primary identity. Email sign-in also requires a Discord DM code.', 'Your account')}
    <div class="account-layout"><section class="panel"><div class="account-profile"><img class="avatar large" src="${escapeHtml(avatarUrl(state.user))}" alt=""><div><span class="eyebrow">Signed in with Discord</span><h3>${escapeHtml(state.user.username)}</h3><code>${escapeHtml(state.user.id)}</code></div></div><div class="security-facts"><span>${icon('shield', 17)} Server access follows current Discord permissions</span><span>${icon('lock', 17)} Session tokens and passwords are stored as hashes</span><span>${icon('clock', 17)} Audit events are retained for 90 days</span></div></section>
      <section class="panel"><div class="panel-header"><div><h3>Email and password</h3><p>${state.user.email ? `Linked to ${escapeHtml(state.user.email)}.` : 'Optional email sign-in, protected by a Discord verification code.'}</p></div></div><form id="password-form" class="settings-grid"><div class="field"><label for="account-email">Email address</label><input id="account-email" name="email" type="email" maxlength="254" value="${escapeHtml(state.user.email || '')}" required></div>${state.user.hasPassword ? '<div class="field"><label for="account-current-password">Current password</label><input id="account-current-password" name="currentPassword" type="password" autocomplete="current-password" required></div>' : ''}<div class="field"><label for="account-password">${state.user.hasPassword ? 'New password' : 'Set a password'}</label><input id="account-password" name="password" type="password" minlength="12" maxlength="200" autocomplete="new-password" required><small>Use at least 12 characters.</small></div><div class="form-actions wide"><button class="primary-button" type="submit">Save email sign-in</button></div></form></section></div>
    <section class="notice spaced-top">${icon('shield', 17)} Saving credentials revokes every active dashboard session and signs this browser in with a fresh session. Never share Discord verification codes.</section>`;
  content.querySelector('#password-form').addEventListener('submit', saveAccount);
}

async function saveAccount(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  setBusy(button, true, 'Saving…');
  try {
    const values = Object.fromEntries(new FormData(form));
    const result = await api('/api/account/password', { method: 'POST', body: JSON.stringify(values) });
    state.csrf = result.csrfToken;
    state.user.email = values.email.trim().toLowerCase();
    state.user.hasPassword = true;
    notify('Email sign-in updated. Other sessions were signed out.');
    await renderAccount(app.querySelector('#page-content'));
  } catch (error) {
    notify(error.message, true);
    setBusy(button, false);
  }
}

export function renderNoGuild(content) {
  content.innerHTML = `${pageHeading('No server selected', 'Invite Herox to a server where you have Administrator permission.', 'Getting started')}<section class="panel">${emptyState('Your workspace will appear here', 'Once the bot is in a server you administer, sign out and sign in again to refresh access.', '<a class="primary-button" href="/docs" data-route="docs">Read setup docs</a>')}</section>`;
}

export function resetGuildView() {
  state.memberAfter = '';
  state.memberHistory = [];
  state.memberSearch = '';
  state.memberNext = null;
  commandSearch = '';
  commandCategory = 'all';
  writeStorage('herox_guild', state.guildId);
}
