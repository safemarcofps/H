'use strict';

const {
  EmbedBuilder,
} = require('discord.js');

const modLogStore = require('./modLogStore');
const ACCENT = 0xffbc65;
const RED_ACTIONS = new Set([
  'ban', 'jail', 'leave', 'voicedisconnect', 'kick', 'timeout', 'warn', 'mute', 'deafen',
  'roledelete', 'removerole', 'invitedelete', 'removeemoji', 'removesticker',
  'removesoundboard', 'delete', 'clear', 'channeldelete',
]);
const GREEN_ACTIONS = new Set([
  'unban', 'unjail', 'join', 'untimeout', 'unwarn', 'unmute', 'undeafen', 'addsticker', 'addemoji',
  'invitecreate', 'addsoundboard', 'channelcreate', 'rolecreate', 'addrole',
]);
const RED = 0xc00000;
const GREEN = 0x36c000;

const ACTIONS = {
  rolecreate:  { label: 'Role Created' },
  roledelete:  { label: 'Role Deleted' },
  roleupdate:  { label: 'Role Updated' },
  apply:      { label: 'Application Decision' },
  ban:        { label: 'Member Banned' },
  unban:      { label: 'Member Unbanned' },
  kick:       { label: 'Member Kicked' },
  jail:       { label: 'Member Jailed' },
  unjail:     { label: 'Member Unjailed' },
  timeout:    { label: 'Member Timed Out' },
  untimeout:  { label: 'Timeout Removed' },
  mute:       { label: 'Member Muted' },
  unmute:     { label: 'Member Unmuted' },
  deafen:     { label: 'Member Deafened' },
  undeafen:   { label: 'Member Undeafened' },
  warn:       { label: 'Member Warned' },
  unwarn:     { label: 'Warn Removed' },
  nick:       { label: 'Nickname Changed' },
  memberupdate: { label: 'Member Updated' },
  addrole:    { label: 'Role Added' },
  removerole: { label: 'Role Removed' },
  roleedit:   { label: 'Role Updated' },
  clear:      { label: 'Messages Purged' },
  delete:     { label: 'Message Deleted' },
  edit:       { label: 'Message Edited' },
  channelcreate: { label: 'Channel Created' },
  channeldelete: { label: 'Channel Deleted' },
  channelperms: { label: 'Channel Permissions Updated' },
  mperm:      { label: 'Channel Permissions Updated' },
  lock:       { label: 'Channel Locked' },
  unlock:     { label: 'Channel Unlocked' },
  hide:       { label: 'Channel Hidden' },
  unhide:     { label: 'Channel Revealed' },
  verify:     { label: 'Member Verified' },
  addemoji:   { label: 'Emoji Added' },
  addsticker: { label: 'Sticker Added' },
  move:       { label: 'Member Moved' },
  voicemove:  { label: 'Member Switched Voice' },
  voicedisconnect: { label: 'Member Disconnected' },
  invite:     { label: 'Invite Used' },
  invitedelete: { label: 'Invite Deleted' },
  ticket:     { label: 'Ticket Activity' },
  leave:      { label: 'Member Left' },
  channelupdate: { label: 'Channel Updated' },
  join:       { label: 'Member Joined' },
  memberinvited: { label: 'Member Invited' },
  invitecreate: { label: 'Invite Created' },
  serverupdate: { label: 'Server Updated' },
  servername: { label: 'Server Name Updated' },
  serveravatar: { label: 'Server Avatar Updated' },
  serverbanner: { label: 'Server Banner Updated' },
  serverdescription: { label: 'Server Description Updated' },
  removeemoji: { label: 'Emoji Removed' },
  removesticker: { label: 'Sticker Removed' },
  addsoundboard: { label: 'Soundboard Sound Added' },
  removesoundboard: { label: 'Soundboard Sound Removed' },
};

function fmtTime(d = Date.now()) {
  return new Date(d).toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const DEFAULT_AVATAR = 'https://cdn.discordapp.com/embed/avatars/0.png';

function avatarOf(user) {
  if (!user) return DEFAULT_AVATAR;
  try {
    if (typeof user.displayAvatarURL === 'function') {
      return user.displayAvatarURL({ size: 256, extension: 'png' }) || DEFAULT_AVATAR;
    }
    if (user.user && typeof user.user.displayAvatarURL === 'function') {
      return user.user.displayAvatarURL({ size: 256, extension: 'png' }) || DEFAULT_AVATAR;
    }
  } catch {  }
  return DEFAULT_AVATAR;
}

function tagOf(user) {
  if (!user) return 'Unknown';
  if (user.tag) return user.tag;
  if (user.user && user.user.tag) return user.user.tag;
  if (user.username) return user.username;
  return String(user.id || 'Unknown');
}

function targetName(action, target) {
  if (!target) return 'Unknown';

  const channelActions = new Set([
    'channelcreate', 'channeldelete', 'channelupdate', 'channelperms', 'mperm',
    'lock', 'unlock', 'hide', 'unhide'
  ]);
  const actualRoleActions = new Set([
    'rolecreate', 'roledelete', 'roleupdate', 'roleedit',
    'addemoji', 'removeemoji', 'addsticker', 'removesticker',
    'addsoundboard', 'removesoundboard'
  ]);

  if (channelActions.has(action)) {
    const channelId = target.id || target.channelId;
    if (channelId) return `<#${channelId}>`;
    return target.name || target.username || target.tag?.replace(/^#/, '') || 'Unknown';
  }

  if (action === 'invitecreate' || action === 'invitedelete') {
    return String(target.code || target.id || target.inviteId || 'Unknown');
  }

  if (actualRoleActions.has(action)) {
    const roleId = target.id || target.roleId || target.user?.id;
    if (roleId) return `<@&${roleId}>`;
    return target.name || target.username || target.tag?.replace(/^#/, '') || target.user?.tag || 'Unknown';
  }

  const userId = target.id || target.user?.id || target.member?.id;
  if (userId && !['rolecreate', 'roledelete', 'roleupdate', 'roleedit'].includes(action)) {
    return `<@${userId}>`;
  }

  if (['addrole', 'removerole'].includes(action)) {
    const memberUserId = target.id || target.user?.id;
    return memberUserId ? `<@${memberUserId}>` : tagOf(target);
  }

  return tagOf(target);
}

function idOf(user) {
  if (!user) return null;
  return user.id || user.soundId || user.sound_id || (user.user && user.user.id) || null;
}

function relativeAge(date) {
  if (!date) return 'unknown';
  const ts = date instanceof Date ? date.getTime() : new Date(date).getTime();
  if (Number.isNaN(ts)) return 'unknown';
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return `${diff}s ago`;
  const minutes = Math.floor(diff / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.floor(days / 365);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

function formatRoleValue(guild, value) {
  if (value == null) return value;
  if (Array.isArray(value)) return value.map((entry) => formatRoleValue(guild, entry)).join(', ');
  if (typeof value !== 'string') return value;

  const text = value.trim();
  if (!text) return text;

  const regex = /^\d{15,22}$/;
  if (regex.test(text)) return `<@&${text}>`;

  const guildRoles = guild && guild.roles && guild.roles.cache ? guild.roles.cache : null;
  if (guildRoles) {
    const match = guildRoles.find((role) => role && role.name && role.name.toLowerCase() === text.toLowerCase());
    if (match) return `<@&${match.id}>`;
  }

  return text;
}

function formatNameValue(guild, value) {
  if (value == null) return value;
  if (Array.isArray(value)) return value.map((entry) => formatNameValue(guild, entry)).join(', ');
  if (typeof value !== 'string') return value;

  const text = value.trim();
  if (!text) return text;

  const regex = /^\d{15,22}$/;
  if (regex.test(text)) return `<@${text}>`;

  const guildMembers = guild && guild.members && guild.members.cache ? guild.members.cache : null;
  if (guildMembers) {
    const match = guildMembers.find((member) => {
      if (!member || !member.user) return false;
      const u = member.user;
      const alias = [
        u.username,
        u.globalName,
        `${u.username}#${u.discriminator}`,
        member.displayName,
      ].filter(Boolean).map((item) => String(item).toLowerCase());
      return alias.includes(text.toLowerCase());
    });
    if (match) return `<@${match.id}>`;
  }

  return text;
}

function buildLogContainer({ action, target, moderator, reason, extra, guild }) {
  const meta = ACTIONS[action] || { label: action };
  const color = RED_ACTIONS.has(action) ? RED : GREEN_ACTIONS.has(action) ? GREEN : ACCENT;
  const targetId = idOf(target);
  const targetTag = targetName(action, target);
  const modId = idOf(moderator);
  const modTag = tagOf(moderator);

  const lines = [];

  if (action === 'join' && target) {
    const userObj = target.user || target;
    const username = userObj?.globalName || userObj?.username || userObj?.tag || targetTag;
    const createdAt = userObj?.createdAt || target?.createdAt;
    const memberCount = target?.guild?.memberCount ?? target?.memberCount ?? 'Unknown';
    lines.push(`**User:** <@${targetId}>`);
    lines.push(`**ID:** \`${targetId}\``);
    lines.push(`**Created:** ${relativeAge(createdAt)}`);
    lines.push(`**Members:** ${memberCount}`);
  } else if (action === 'leave' && target) {
    const userObj = target.user || target;
    const username = userObj?.globalName || userObj?.username || userObj?.tag || targetTag;
    const joinedAt = target.joinedAt || userObj?.joinedAt;
    const guildRef = guild || target?.guild || moderator?.guild;
    const rolesText = target.roles?.cache ? Array.from(target.roles.cache.values())
      .filter((role) => role && role.id !== target.guild?.id)
      .slice(0, 3)
      .map((role) => `<@&${role.id}>`)
      .join(' • ') || '@ • Unverified' : '@ • Unverified';
    const memberCount = target.guild?.memberCount ?? target?.memberCount ?? 'Unknown';
    lines.push(`**User:** <@${targetId}>`);
    lines.push(`**ID:** \`${targetId}\``);
    lines.push(`**Joined:** ${relativeAge(joinedAt)}`);
    lines.push(`**Roles:** ${rolesText}`);
    lines.push(`**Members:** ${memberCount}`);
  } else {
    const assetActions = ['addemoji', 'removeemoji', 'addsticker', 'removesticker', 'addsoundboard', 'removesoundboard'];
    const channelLogActions = ['channelcreate', 'channeldelete', 'channelupdate', 'channelperms', 'mperm', 'lock', 'unlock', 'hide', 'unhide'];
    const extraAssetName = assetActions.includes(action) && extra && typeof extra === 'object' ? extra.Name : null;
    if (targetTag !== 'Unknown') {
      const label = ['move', 'voicemove', 'voicedisconnect'].includes(action) ? 'User' : 'Name';
      lines.push(`**${label}:** ${targetTag}`);
    } else if (channelLogActions.includes(action) && extra && typeof extra === 'object' && extra.Channel) {
      lines.push(`**Name:** ${extra.Channel}`);
    } else if (extraAssetName) {
      lines.push(`**Name:** ${extraAssetName}`);
    }

    if (target && targetId && !['move', 'voicemove', 'voicedisconnect'].includes(action)) {
      const isRoleAction = ['rolecreate', 'roledelete', 'roleupdate', 'roleedit'].includes(action);
      if (!lines.some((line) => line.startsWith('**Name:**') || line.startsWith('**User:**')) && !isRoleAction) {
        lines.push(`**Name:** <@${targetId}>`);
      }
    }
    if (targetId) lines.push(`**ID:** \`${targetId}\``);
    if (reason) lines.push(`**Reason:** ${reason}`);

    if (extra && typeof extra === 'object') {
      for (const [k, v] of Object.entries(extra)) {
        if (v === null || v === undefined || v === '') continue;
        if (k === 'Name' && assetActions.includes(action)) continue;

        const roleActionSet = new Set(['rolecreate', 'roledelete', 'roleupdate', 'roleedit']);
        const memberNameActionSet = new Set(['addrole', 'removerole']);

        const isRoleLikeField = /role|roles/i.test(k) && roleActionSet.has(action);
        const isMemberNameField = k === 'Name' && memberNameActionSet.has(action);

        const field = isRoleLikeField
          ? formatRoleValue(guild || target?.guild || moderator?.guild, String(v))
          : isMemberNameField || k === 'Name'
            ? formatNameValue(guild || target?.guild || moderator?.guild, String(v))
            : v;

        lines.push(`**${k}:** ${field}`);
      }
    } else if (typeof extra === 'string' && extra.trim()) {
      lines.push(extra.trim());
    }
  }

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(meta.label);

  if (lines.length) embed.setDescription(lines.map((line) => `> ${line}`).join('\n'));
  if (modId) embed.setFooter({ text: `${modTag}・${fmtTime()}`, iconURL: avatarOf(moderator) });

  return embed;
}

async function log(guild, action, payload) {
  if (!guild || !action) return false;
  try {
    let channelId = modLogStore.getChannel(guild.id, action);
    if (!channelId && action === 'invitedelete') {
      channelId = modLogStore.getChannel(guild.id, 'invite')
        || modLogStore.getChannel(guild.id, 'invitecreate');
    }
    if (!channelId && ['join', 'leave', 'move', 'voicemove', 'voicedisconnect', 'mute', 'unmute', 'deafen', 'undeafen', 'warn', 'unwarn', 'nick', 'memberupdate', 'ticket'].includes(action)) {
      channelId = modLogStore.getChannel(guild.id, action === 'voicemove' || action === 'voicedisconnect' ? 'move' : 'join')
        || modLogStore.getChannel(guild.id, 'join');
    }
    let channel = channelId
      ? (guild.channels.cache.get(channelId)
         || await guild.channels.fetch(channelId).catch(() => null))
      : null;

    if (!channel || !channel.isTextBased || !channel.isTextBased()) {
      const wantedNames = new Set([
        `${action}-logs`,
        `${action}_logs`,
        `${action}-log`,
        '・mod・logs',
        'mod-logs',
        'mod-log',
        'logs',
        'audit-logs',
        'audit-log',
      ]);
      const candidate = guild.channels.cache.find(
        (c) => c && c.isTextBased && c.isTextBased() &&
               typeof c.name === 'string' && wantedNames.has(c.name.toLowerCase())
      );
      if (candidate) {
        const me = guild.members.me;
        const perms = me ? candidate.permissionsFor(me) : null;
        if (perms && perms.has('SendMessages') && perms.has('ViewChannel')) {
          channel = candidate;

          try { modLogStore.setChannel(guild.id, action, candidate.id); } catch {}
        }
      }
    }

    if (!channel || !channel.isTextBased || !channel.isTextBased()) return false;

    const { mentionEveryone, ...logPayload } = payload || {};
    const embed = buildLogContainer({ action, guild, ...logPayload });
    await channel.send({
      ...(mentionEveryone ? { content: '@everyone' } : {}),
      embeds: [embed],
      allowedMentions: { parse: mentionEveryone ? ['everyone'] : [] },
    });
    return true;
  } catch (e) {
    console.error(`[modLogger:${action}]`, e?.stack || e?.message || e);
    return false;
  }
}

module.exports = { log, ACTIONS, ACCENT, buildLogContainer };
