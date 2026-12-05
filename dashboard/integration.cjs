'use strict';

const accessStore = require('../lib/accessStore');
const autoroleStore = require('../lib/autoroleStore');
const counterStore = require('../lib/counterStore');
const commandStyleStore = require('../lib/commandStyleStore');
const mediaGalleryStore = require('../lib/mediaGalleryStore');
const dashboardStore = require('../lib/dashboardStore');
const emojiStore = require('../lib/emojiStore');
const extras = require('../lib/extras');
const emojiCatalog = require('../lib/emojis.json');
const jailStore = require('../lib/jailStore');
const jailerStore = require('../lib/jailerStore');
const { LOG_CATEGORIES } = require('../lib/logCategories');
const { ChannelType } = require('discord.js');
const modLogStore = require('../lib/modLogStore');
const securityStore = require('../lib/securityStore');
const unverifiedStore = require('../lib/unverifiedStore');
const verifyStore = require('../lib/verifyStore');
const { prefixFor, savePrefix } = require('../models/settings/prefix');
const LOG_ACTIONS = new Set([
  ...Object.values(LOG_CATEGORIES).flatMap(category => category.actions),
  'verify',
]);

function getGuildSettings(guildId) {
  const verify = verifyStore.getConfig(guildId);
  const jail = jailStore.getConfig(guildId);
  const security = securityStore.getGuildConfig(guildId);
  const ticket = extras.getTicketCfg(guildId);
  const counter = counterStore.getCounter(guildId) || {};
  const serverConfig = extras.getCfg(guildId);
  const responseAccent = extras.getTheme(guildId);

  return {
    verifiedRoleId: verify.verifiedRole || null,
    verifiedFemaleRoleId: verify.verifiedFemaleRole || null,
    verificatorRoleIds: extras.getVerificatorRoles(guildId),
    unverifiedRoleIds: unverifiedStore.getForGuild(guildId),
    verifyLogChannelId: modLogStore.getChannel(guildId, 'verify'),
    jailRoleId: jail.role || null,
    jailerRoleIds: jailerStore.getJailerRoles(guildId),
    jailLogChannelId: jail.logChannel || null,
    autoroleIds: autoroleStore.getForGuild(guildId),
    antiBots: Boolean(security.antibots),
    antiLinks: Boolean(security.antilinks),
    antiAbuse: Boolean(security.antiabuse),
    antiWebhook: Boolean(serverConfig.antiwebhook),
    inviteLogChannelId: extras.getInviteLog(guildId),
    jointrackLogChannelId: extras.getJointrackLog(guildId),
    applicationPanelChannelId: extras.getApplyPanelChannel(guildId),
    applicationReviewChannelId: extras.getApplyReviewChannel(guildId),
    ticketCategoryId: ticket.category || null,
    ticketPanelChannelId: ticket.panelChannel || null,
    ticketSupportRoleIds: [...ticket.supportRoles],
    memberCounterChannelId: counter.memberChannelId || null,
    voiceCounterChannelId: counter.voiceChannelId || null,
    responseAccent: Number.isInteger(responseAccent)
      ? `#${responseAccent.toString(16).padStart(6, '0')}`
      : '#C7B7A3',
    noPrefix: Boolean(extras.getServerNoPrefix(guildId)),
    moderationLogChannels: { ...modLogStore.getConfig(guildId).channels },
  };
}

function replaceItems(current, next, add, remove, guildId) {
  const wanted = new Set(next);
  for (const id of current) {
    if (!wanted.has(id)) remove(guildId, id);
  }
  const existing = new Set(current);
  for (const id of wanted) {
    if (!existing.has(id)) add(guildId, id);
  }
}

function applyGuildSettings(guildId, updates) {
  if ('verifiedRoleId' in updates) verifyStore.setVerifiedRole(guildId, updates.verifiedRoleId);
  if ('verifiedFemaleRoleId' in updates) verifyStore.setVerifiedFemaleRole(guildId, updates.verifiedFemaleRoleId);
  if ('verificatorRoleIds' in updates) {
    replaceItems(extras.getVerificatorRoles(guildId), updates.verificatorRoleIds, extras.addVerificatorRole, extras.removeVerificatorRole, guildId);
  }
  if ('unverifiedRoleIds' in updates) {
    replaceItems(unverifiedStore.getForGuild(guildId), updates.unverifiedRoleIds, unverifiedStore.addForGuild, unverifiedStore.removeFromGuild, guildId);
  }
  if ('verifyLogChannelId' in updates) modLogStore.setChannel(guildId, 'verify', updates.verifyLogChannelId);
  if ('jailRoleId' in updates) jailStore.setRole(guildId, updates.jailRoleId);
  if ('jailerRoleIds' in updates) {
    replaceItems(jailerStore.getJailerRoles(guildId), updates.jailerRoleIds, jailerStore.addJailerRole, jailerStore.removeJailerRole, guildId);
  }
  if ('jailLogChannelId' in updates) jailStore.setLogChannel(guildId, updates.jailLogChannelId);
  if ('autoroleIds' in updates) {
    replaceItems(autoroleStore.getForGuild(guildId), updates.autoroleIds, autoroleStore.addForGuild, autoroleStore.removeFromGuild, guildId);
  }
  if ('antiBots' in updates) securityStore.setModule(guildId, 'antibots', updates.antiBots);
  if ('antiLinks' in updates) securityStore.setModule(guildId, 'antilinks', updates.antiLinks);
  if ('antiAbuse' in updates) securityStore.setModule(guildId, 'antiabuse', updates.antiAbuse);
  if ('antiWebhook' in updates) extras.setCfg(guildId, { antiwebhook: updates.antiWebhook });
  if ('inviteLogChannelId' in updates) extras.setInviteLog(guildId, updates.inviteLogChannelId);
  if ('jointrackLogChannelId' in updates) extras.setJointrackLog(guildId, updates.jointrackLogChannelId);

  if ('applicationPanelChannelId' in updates || 'applicationReviewChannelId' in updates) {
    const config = getGuildSettings(guildId);
    extras.setApplyConfig(
      guildId,
      'applicationPanelChannelId' in updates ? updates.applicationPanelChannelId : config.applicationPanelChannelId,
      'applicationReviewChannelId' in updates ? updates.applicationReviewChannelId : config.applicationReviewChannelId,
    );
  }

  if ('ticketCategoryId' in updates || 'ticketPanelChannelId' in updates || 'ticketSupportRoleIds' in updates) {
    const ticketUpdates = {};
    if ('ticketCategoryId' in updates) ticketUpdates.category = updates.ticketCategoryId;
    if ('ticketPanelChannelId' in updates) ticketUpdates.panelChannel = updates.ticketPanelChannelId;
    if ('ticketSupportRoleIds' in updates) ticketUpdates.supportRoles = updates.ticketSupportRoleIds;
    extras.setTicketCfg(guildId, ticketUpdates);
  }

  if ('memberCounterChannelId' in updates || 'voiceCounterChannelId' in updates) {
    const current = counterStore.getCounter(guildId) || {};
    counterStore.setCounter(
      guildId,
      'memberCounterChannelId' in updates ? updates.memberCounterChannelId : current.memberChannelId || null,
      'voiceCounterChannelId' in updates ? updates.voiceCounterChannelId : current.voiceChannelId || null,
    );
  }

  if ('responseAccent' in updates) extras.setTheme(guildId, Number.parseInt(updates.responseAccent.slice(1), 16));
  if ('noPrefix' in updates) extras.setServerNoPrefix(guildId, updates.noPrefix);
  if ('moderationLogChannels' in updates) {
    for (const [action, channelId] of Object.entries(updates.moderationLogChannels)) {
      modLogStore.setChannel(guildId, action, channelId);
    }
  }

  return getGuildSettings(guildId);
}

function isBotAdmin(userId) {
  const configuredIds = [
    ...(process.env.DEV_IDS || '').split(','),
    ...(process.env.BOT_ADMIN_IDS || '').split(','),
    ...(process.env.OWNER_IDS || '').split(','),
    process.env.ADMIN_ID || '',
  ].map(id => id.trim()).filter(Boolean);
  return accessStore.isOwner(userId) || configuredIds.includes(userId);
}

function listCommands(client) {
  const commands = new Map();
  for (const command of new Set(client.commands.values())) {
    if (!command || typeof command.name !== 'string' || command.name.startsWith('__')) continue;
    const name = command.name.toLowerCase();
    commands.set(name, {
      name,
      description: command.description || '',
      category: client.commandCategories?.get(name) || command.category || 'other',
      aliases: Array.isArray(command.aliases) ? command.aliases : [],
      usage: command.usage || name,
      cooldown: Number.isFinite(command.cooldown) ? command.cooldown : 0,
      prefix: true,
      slash: false,
    });
  }
  for (const command of client.slashCommands?.values() || []) {
    const data = typeof command.data?.toJSON === 'function' ? command.data.toJSON() : command.data;
    const name = String(command.name || data?.name || '').toLowerCase();
    if (!name || name.startsWith('__')) continue;
    const existing = commands.get(name);
    if (existing) {
      existing.slash = true;
      if (!existing.description) existing.description = data?.description || '';
      continue;
    }
    commands.set(name, {
      name,
      description: data?.description || command.description || '',
      category: client.slashCategories?.get(name) || command.category || 'slash',
      aliases: [],
      usage: `/${name}`,
      cooldown: Number.isFinite(command.cooldown) ? command.cooldown : 0,
      prefix: false,
      slash: true,
    });
  }
  return [...commands.values()]
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

function getRequiredEmojis() {
  const emojis = new Map();
  for (const value of Object.values(emojiCatalog)) {
    const match = /^<(a?):([A-Za-z0-9_]{2,32}):(\d{15,21})>$/.exec(value);
    if (!match || emojis.has(match[2])) continue;
    emojis.set(match[2], {
      name: match[2],
      id: match[3],
      animated: Boolean(match[1]),
      markup: value,
    });
  }
  return [...emojis.values()];
}

function getGuildStats(guildId, guild) {
  const config = getGuildSettings(guildId);
  return {
    configuredFeatures: [
      config.verifiedRoleId,
      config.jailRoleId,
      config.verifyLogChannelId,
      config.jailLogChannelId,
      config.inviteLogChannelId,
      config.jointrackLogChannelId,
      config.applicationPanelChannelId,
      config.ticketPanelChannelId,
      config.memberCounterChannelId,
      config.voiceCounterChannelId,
    ].filter(Boolean).length,
    enabledSecurityFeatures: [config.antiBots, config.antiLinks, config.antiAbuse, config.antiWebhook].filter(Boolean).length,
    jailedMembers: Object.keys(jailStore.getConfig(guildId).prisoners || {}).length,
    textChannels: guild.channels.cache.filter(channel => [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)).size,
    voiceChannels: guild.channels.cache.filter(channel => channel.type === ChannelType.GuildVoice).size,
  };
}

module.exports = {
  accessStore,
  aliasStore: require('../lib/aliasStore'),
  dashboardStore,
  commandStyleStore,
  mediaGalleryStore,
  emojiStore,
  getRequiredEmojis,
  getGuildSettings,
  applyGuildSettings,
  getGuildPrefix: prefixFor,
  setGuildPrefix: savePrefix,
  isBotAdmin,
  listCommands,
  getGuildStats,
  LOG_CATEGORIES,
  LOG_ACTIONS,
};
