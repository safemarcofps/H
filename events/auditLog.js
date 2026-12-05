'use strict';

const { Events, AuditLogEvent, PermissionsBitField } = require('discord.js');
const modLogger = require('../lib/modLogger');
const voiceMoveStore = require('../lib/voiceMoveStore');

const AUDIT_ACTIONS = new Map([
  [AuditLogEvent.RoleCreate, 'rolecreate'],
  [AuditLogEvent.RoleDelete, 'roledelete'],
  [AuditLogEvent.RoleUpdate, 'roleupdate'],
  [AuditLogEvent.ChannelCreate, 'channelcreate'],
  [AuditLogEvent.ChannelDelete, 'channeldelete'],
  [AuditLogEvent.ChannelOverwriteCreate, 'channelperms'],
  [AuditLogEvent.ChannelOverwriteUpdate, 'channelperms'],
  [AuditLogEvent.ChannelOverwriteDelete, 'channelperms'],
  [AuditLogEvent.MemberKick, 'kick'],
  [AuditLogEvent.MemberBanAdd, 'ban'],
  [AuditLogEvent.MemberBanRemove, 'unban'],
  [AuditLogEvent.MemberMove, 'move'],
  [AuditLogEvent.MemberDisconnect, 'voicedisconnect'],
  [AuditLogEvent.MemberUpdate, 'memberupdate'],
  [AuditLogEvent.InviteCreate, 'invitecreate'],
  [AuditLogEvent.InviteDelete, 'invitedelete'],
  [AuditLogEvent.EmojiCreate, 'addemoji'],
  [AuditLogEvent.EmojiDelete, 'removeemoji'],
  [AuditLogEvent.StickerCreate, 'addsticker'],
  [AuditLogEvent.StickerDelete, 'removesticker'],
  [AuditLogEvent.SoundboardSoundCreate, 'addsoundboard'],
  [AuditLogEvent.SoundboardSoundDelete, 'removesoundboard'],
  [AuditLogEvent.MessageDelete, 'delete'],
  [AuditLogEvent.MessageBulkDelete, 'clear'],
]);

function actionFor(entry) {
  if (entry.action === AuditLogEvent.GuildUpdate) {
    const keys = new Set((entry.changes || []).map((change) => change.key));
    if (keys.has('name')) return 'servername';
    if (keys.has('icon')) return 'serveravatar';
    if (keys.has('banner')) return 'serverbanner';
    if (keys.has('description')) return 'serverdescription';
    return 'serverupdate';
  }

  if (entry.action === AuditLogEvent.MemberUpdate) {
    const changes = entry.changes || [];
    const keys = new Set(changes.map((change) => change.key));
    const timeoutChange = changes.find((change) => change.key === 'communication_disabled_until');
    if (timeoutChange) return timeoutChange.new ? 'timeout' : 'untimeout';

    const normalizeState = (value) => {
      if (typeof value === 'boolean') return value;
      if (typeof value === 'string') return ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
      if (typeof value === 'number') return value !== 0;
      return !!value;
    };

    const checkStateChange = (keyNames, onAction, offAction) => {
      const change = changes.find((item) => keyNames.includes(item.key));
      if (!change) return null;
      const oldVal = normalizeState(change.old);
      const newVal = normalizeState(change.new);
      if (newVal === false && oldVal === true) return offAction;
      if (newVal === true && oldVal === false) return onAction;
      return null;
    };

    const muteResult = checkStateChange(['mute', 'self_mute'], 'mute', 'unmute');
    if (muteResult) return muteResult;

    const deafResult = checkStateChange(['deaf', 'self_deaf'], 'deafen', 'undeafen');
    if (deafResult) return deafResult;

    if (keys.has('nick')) return 'nick';
    return 'memberupdate';
  }

  if (entry.action === AuditLogEvent.MemberRoleUpdate) {
    const keys = new Set((entry.changes || []).map((change) => change.key));
    if (keys.has('$add')) return 'addrole';
    if (keys.has('$remove')) return 'removerole';
    return 'mperm';
  }

  return AUDIT_ACTIONS.get(entry.action) || null;
}

function bitfield(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    value = value.bitfield ?? value.value ?? value.new ?? value.old;
  }
  if (typeof value === 'string' && /^\d+$/.test(value)) value = BigInt(value);
  if (value === undefined || value === null || value === '' || value === 0 || value === 0n) return 0n;
  return new PermissionsBitField(value ?? 0).bitfield;
}

function permissionNames(value) {
  return new PermissionsBitField(value).toArray().map((name) => name.replace(/[A-Z]/g, (letter) => ` ${letter}`).trim());
}

function roleChanges(entry, action) {
  const changeKey = action === 'addrole' ? '$add' : action === 'removerole' ? '$remove' : null;
  const change = changeKey && entry.changes?.find((item) => item.key === changeKey);
  const values = Array.isArray(change?.new) ? change.new : Array.isArray(change?.old) ? change.old : [];
  return values.map((value) => value && typeof value === 'object' ? value : { id: value });
}

function channelLabel(guild, channelId) {
  if (!channelId) return 'Unknown';
  const channel = guild.channels.cache.get(channelId);
  return channel?.name ? `${channel.name} (<#${channelId}>)` : `<#${channelId}>`;
}

function auditTargetId(entry) {
  const idChange = (entry.changes || []).find((change) => ['id', 'sound_id', 'soundId'].includes(change.key));
  const candidates = [
    entry.targetId,
    entry.target?.id,
    entry.target?.soundId,
    entry.target?.sound_id,
    entry.target?.sound?.soundId,
    entry.options?.id,
    entry.options?.sound_id,
    entry.options?.soundId,
    idChange?.new,
    idChange?.old,
  ];
  return candidates
    .map((value) => value && typeof value === 'object' ? (value.id ?? value.value) : value)
    .find((value) => value !== undefined && value !== null && String(value).trim()) || null;
}

async function assetName(entry, guild, action) {
  const assetActions = new Set(['addemoji', 'removeemoji', 'addsticker', 'removesticker', 'addsoundboard', 'removesoundboard']);
  if (!assetActions.has(action)) return null;

  const target = entry.target;
  const changes = entry.changes || [];
  const nameChange = changes.find((change) => ['name', 'sound_name', 'soundName'].includes(change.key));
  const values = [
    target?.name,
    target?.sound?.name,
    entry.options?.name,
    entry.options?.sound_name,
    nameChange?.new,
    nameChange?.old,
  ];
  const name = values.find((value) => typeof value === 'string' && value.trim());
  if (name) return name.trim();

  if (action === 'addsoundboard' && entry.targetId && guild.soundboardSounds?.fetch) {
    const sound = await guild.soundboardSounds.fetch(entry.targetId).catch(() => null);
    if (sound?.name) return sound.name;
  }
  return null;
}

async function inviteDetails(entry, guild) {
  if (![AuditLogEvent.InviteCreate, AuditLogEvent.InviteDelete].includes(entry.action)) return {};

  const relativeAge = (date) => {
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
    return `${days} day${days === 1 ? '' : 's'} ago`;
  };

  const target = entry.target || null;
  const targetCode = target?.code || entry.options?.code || entry.targetId || 'unknown';
  const channelId = target?.channelId || target?.channel?.id || entry.options?.channel_id || entry.options?.channelId || entry.targetId || null;
  const channelName = target?.channel?.name || (channelId && guild.channels.cache.get(channelId)?.name) || 'unknown';
  const channelMention = channelName && channelId ? `- ${channelName} (<#${channelId}>)` : `- ${channelName || 'unknown'}`;
  const maxUses = target?.maxUses ?? target?.max_uses ?? entry.options?.max_uses ?? entry.options?.maxUses ?? 0;
  const maxAge = target?.maxAge ?? target?.max_age ?? entry.options?.max_age ?? entry.options?.maxAge ?? null;
  const createdAt = target?.createdAt || target?.created_at || entry.options?.created_at || entry.options?.createdAt || Date.now();
  const expiresAt = target?.expiresAt || target?.expires_at ||
    (maxAge && createdAt ? new Date(new Date(createdAt).getTime() + Number(maxAge) * 1000) : null) ||
    null;

  return {
    'Code': `\`${targetCode}\``,
    'Channel': channelMention,
    ...(entry.action === AuditLogEvent.InviteCreate ? {
      'Max uses': maxUses > 0 ? `${maxUses}` : '0',
    } : {}),
  };
}

async function permissionDetails(entry, guild) {
  if (![AuditLogEvent.ChannelOverwriteCreate, AuditLogEvent.ChannelOverwriteUpdate, AuditLogEvent.ChannelOverwriteDelete].includes(entry.action)) {
    return {};
  }

  const candidates = [
    ...(entry.changes || [])
      .filter((change) => ['id', 'role_id', 'roleId'].includes(change.key))
      .flatMap((change) => [change.new, change.old]),
    entry.options?.role_id,
    entry.options?.roleId,
    entry.options?.id,
  ].map((value) => value && typeof value === 'object' ? (value.id ?? value.value) : value)
    .filter((value) => value !== undefined && value !== null && String(value) !== String(entry.targetId));
  const allowChange = entry.changes?.find((change) => change.key === 'allow');
  const denyChange = entry.changes?.find((change) => change.key === 'deny');
  const newAllow = bitfield(allowChange?.new);
  const newDeny = bitfield(denyChange?.new);
  const channel = entry.target || guild.channels.cache.get(entry.targetId);
  const overwrites = channel?.permissionOverwrites?.cache;
  if (overwrites) {
    for (const [id, overwrite] of overwrites) {
      if (bitfield(overwrite.allow) === newAllow && bitfield(overwrite.deny) === newDeny) candidates.push(id);
    }
  }
  const roleNameChange = entry.changes?.find((change) => ['role_name', 'roleName', 'name'].includes(change.key));
  const auditRoleName = entry.options?.role_name || entry.options?.roleName
    || roleNameChange?.new || roleNameChange?.old;
  let roleId = candidates.find((value) => guild.roles.cache.has(String(value)));
  let role = roleId && guild.roles.cache.get(String(roleId));
  if (!role) {
    for (const candidate of candidates) {
      role = await guild.roles.fetch(String(candidate)).catch(() => null);
      if (role) {
        roleId = candidate;
        break;
      }
    }
  }
  const roleName = role?.name || auditRoleName || (roleId ? `<@&${roleId}>` : 'Role unavailable');
  const oldAllow = bitfield(allowChange?.old);
  const oldDeny = bitfield(denyChange?.old);
  const added = permissionNames((newAllow & ~oldAllow) | (oldDeny & ~newDeny));
  const removed = permissionNames((oldAllow & ~newAllow) | (newDeny & ~oldDeny));

  return {
    Role: roleName,
    Added: added.length ? added.join(', ') : 'None',
    Removed: removed.length ? removed.join(', ') : 'None',
  };
}

module.exports = {
  name: Events.GuildAuditLogEntryCreate,
  async execute(entry, guild) {
    const executor = entry.executor;
    if (!guild || !executor || executor.bot) return;

    const action = actionFor(entry);
    if (!action) return;

    const permissionInfo = await permissionDetails(entry, guild);
    const inviteInfo = ['invitecreate', 'invitedelete'].includes(action) ? await inviteDetails(entry, guild) : {};
    const namedAsset = await assetName(entry, guild, action);
    const isRoleAdd = action === 'addrole' || action === 'removerole';
      const changedRoles = roleChanges(entry, action);
      const targetId = auditTargetId(entry) || entry.target?.user?.id || null;
      const target = entry.target || (targetId
        ? await guild.members.fetch(targetId).catch(() => null)
        : null);
      const transition = action === 'move' || action === 'voicedisconnect'
        ? voiceMoveStore.get(guild.id, targetId)
          || voiceMoveStore.getLatest(guild.id, action === 'move' ? 'move' : 'disconnect')
        : null;
      const resolvedTarget = target || transition?.member || (targetId ? { id: targetId } : null);
      const resolvedTargetId = targetId || transition?.userId || resolvedTarget?.id || null;
      const logTarget = resolvedTarget && resolvedTargetId && !resolvedTarget.id && !resolvedTarget.soundId && !resolvedTarget.sound_id
        ? { ...resolvedTarget, id: resolvedTargetId }
        : resolvedTarget;
      const voiceMove = action === 'move' ? transition : null;
      const voiceDisconnect = action === 'voicedisconnect' ? transition : null;
      const currentVoiceChannelId = target?.voice?.channelId || target?.voice?.channel?.id
        || voiceMove?.presentChannelId || null;

    await modLogger.log(guild, action, {
      target: logTarget,
      moderator: executor,
      reason: entry.reason || null,
      extra: {
        ...permissionInfo,
        ...inviteInfo,
        ...(voiceMove ? {
          'From': channelLabel(guild, voiceMove.previousChannelId),
          'To': channelLabel(guild, voiceMove.presentChannelId || currentVoiceChannelId),
        } : {}),
        ...(action === 'move' && !voiceMove ? {
          'From': 'Unknown',
          'To': channelLabel(guild, currentVoiceChannelId),
        } : {}),
        ...(voiceDisconnect ? {
          Channel: channelLabel(guild, voiceDisconnect.disconnectedChannelId),
        } : {}),
        ...(action === 'voicedisconnect' && !voiceDisconnect ? {
          Channel: channelLabel(guild, currentVoiceChannelId),
        } : {}),
        ...(isRoleAdd ? {
            Role: changedRoles.map((role) => `<@&${role.id}>`).join(', '),
        } : {}),
        ...(namedAsset ? { Name: namedAsset } : {}),
        'Audit Action': entry.action,
        'Target ID': resolvedTargetId ? `\`${resolvedTargetId}\`` : null,
      },
    });
  },
};
