'use strict';
const { Events, AuditLogEvent } = require('discord.js');
const extras = require('../lib/extras');
const { updateCounterMessage } = require('../lib/counterStore');
const modLogger = require('../lib/modLogger');
const voiceMoveStore = require('../lib/voiceMoveStore');

function channelLabel(state) {
  if (!state?.channelId) return 'None';
  const channel = state.channel || state.guild?.channels?.cache?.get(state.channelId);
  return channel?.name ? `${channel.name} (<#${state.channelId}>)` : `<#${state.channelId}>`;
}

async function logSelfSwitch(oldState, newState, changedAt) {
  const guild = newState.guild || oldState.guild;
  const userId = newState.member?.id || oldState.member?.id;
  if (!guild || !userId) return;

  try {
    const auditLogs = await guild.fetchAuditLogs({ type: AuditLogEvent.MemberMove, limit: 10 });
    const wasModerated = auditLogs.entries.some((entry) =>
      entry.targetId === userId && entry.createdTimestamp >= changedAt - 3000
    );
    if (wasModerated) return;
  } catch {}

  await modLogger.log(guild, 'voicemove', {
    target: newState.member || oldState.member,
    moderator: newState.member || oldState.member,
    extra: {
      'From': channelLabel(oldState),
      'To': channelLabel(newState),
    },
  });
}

module.exports = {
  name: Events.VoiceStateUpdate,
  async execute(oldState, newState) {
    try {
      const gid = (newState.guild || oldState.guild)?.id;
      const uid = (newState.member || oldState.member)?.id;
      if (!gid || !uid) return;
      const wasIn = !!oldState.channelId;
      const isIn = !!newState.channelId;
      if (!wasIn && isIn) {
        extras.voiceJoin(gid, uid);
      } else if (wasIn && !isIn) {
        voiceMoveStore.set(gid, uid, {
          type: 'disconnect',
          member: newState.member || oldState.member,
          disconnectedChannelId: oldState.channelId,
        });
        extras.voiceLeave(gid, uid);
      } else if (wasIn && isIn && oldState.channelId !== newState.channelId) {
        voiceMoveStore.set(gid, uid, {
          type: 'move',
          member: newState.member || oldState.member,
          previousChannelId: oldState.channelId,
          presentChannelId: newState.channelId,
        });
        setTimeout(() => logSelfSwitch(oldState, newState, Date.now()).catch(() => {}), 1000);
      } else if (!wasIn && !isIn) {
        return;
      }
      await updateCounterMessage((newState.guild || oldState.guild), undefined, newState);
    } catch (e) {
      console.error('[voiceStateUpdate error]', e);
    }
  },
};
