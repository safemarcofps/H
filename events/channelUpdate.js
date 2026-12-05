'use strict';

const { PermissionFlagsBits, ChannelType } = require('discord.js');
const modLogger = require('../lib/modLogger');

module.exports = {
  name: 'channelUpdate',
  async execute(oldChannel, newChannel, client) {
    if (!newChannel.guild) return;

    const changes = [];

    if (oldChannel.name !== newChannel.name) {
      changes.push(`**Name:** \`${oldChannel.name}\` → \`${newChannel.name}\``);
    }

    if (oldChannel.nsfw !== newChannel.nsfw) {
      changes.push(`**NSFW:** ${oldChannel.nsfw ? 'Yes' : 'No'} → ${newChannel.nsfw ? 'Yes' : 'No'}`);
    }

    if (oldChannel.rateLimitPerUser !== newChannel.rateLimitPerUser) {
      changes.push(`**Slowmode:** ${oldChannel.rateLimitPerUser || 0}s → ${newChannel.rateLimitPerUser || 0}s`);
    }

    if (oldChannel.parentId !== newChannel.parentId) {
      const oldParent = oldChannel.parent?.name || 'None';
      const newParent = newChannel.parent?.name || 'None';
      changes.push(`**Category:** ${oldParent} → ${newParent}`);
    }

    if (oldChannel.type === ChannelType.GuildVoice && oldChannel.bitrate !== newChannel.bitrate) {
      changes.push(`**Bitrate:** ${oldChannel.bitrate / 1000}kbps → ${newChannel.bitrate / 1000}kbps`);
    }

    if (oldChannel.type === ChannelType.GuildVoice && oldChannel.userLimit !== newChannel.userLimit) {
      const oldLimit = oldChannel.userLimit === 0 ? 'Unlimited' : oldChannel.userLimit;
      const newLimit = newChannel.userLimit === 0 ? 'Unlimited' : newChannel.userLimit;
      changes.push(`**User Limit:** ${oldLimit} → ${newLimit}`);
    }

    if (changes.length === 0) return;

    let moderator = null;
    try {
      const auditLogs = await newChannel.guild.fetchAuditLogs({
        type: 11,
        limit: 5,
      });
      const entry = auditLogs.entries.find(
        e => e.target?.id === newChannel.id && Date.now() - e.createdTimestamp < 5000
      );
      if (entry) moderator = entry.executor;
    } catch (e) {
      console.error('[channelUpdate] audit log error:', e);
    }

    await modLogger.log(newChannel.guild, 'channelupdate', {
      target: { id: newChannel.id, tag: `#${newChannel.name}`, username: newChannel.name },
      moderator: moderator || { id: null, tag: 'Unknown' },
      reason: changes.join('\n'),
      extra: {
        'Channel': `<#${newChannel.id}>`,
        'Type': newChannel.type === ChannelType.GuildText ? 'Text' :
                newChannel.type === ChannelType.GuildVoice ? 'Voice' :
                newChannel.type === ChannelType.GuildCategory ? 'Category' : 'Other',
      },
    });
  },
};
