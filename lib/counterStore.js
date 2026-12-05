'use strict';
const EMOJIS = require('./emojis.json');

const db = require('./db');

const COUNTER_REFRESH_MS = 1000;
let refreshTimer = null;

function ensure() {
  const d = db.getData();
  if (!d.counters || typeof d.counters !== 'object') d.counters = {};
  return d;
}

function getCounter(guildId) {
  return ensure().counters[guildId] || null;
}

function setCounter(guildId, memberChannelId, voiceChannelId) {
  const d = ensure();
  d.counters[guildId] = { memberChannelId, voiceChannelId };
  db.save();
  return d.counters[guildId];
}

function clearCounter(guildId) {
  const d = ensure();
  const had = !!d.counters[guildId];
  delete d.counters[guildId];
  if (had) db.save();
  return had;
}

function getCounterCounts(guild, currentVoiceState) {
  if (!guild) return { members: 0, voice: 0 };
  const members = guild.memberCount ?? guild.members?.cache?.size ?? 0;
  const voiceStates = guild.voiceStates?.cache;
  let voice = voiceStates?.filter(
    (state) => state.channelId && state.id !== currentVoiceState?.id && !state.member?.user?.bot
  ).size ?? 0;
  if (currentVoiceState?.channelId && !currentVoiceState.member?.user?.bot) voice += 1;
  return { members, voice };
}

async function ensureCounterChannels(guild, categoryId) {
  if (!guild) return { memberChannel: null, voiceChannel: null };

  const saved = getCounter(guild.id);
  if (!saved) return { memberChannel: null, voiceChannel: null };

  const memberChannel = saved?.memberChannelId
    ? (guild.channels.cache.get(saved.memberChannelId) || await guild.channels.fetch(saved.memberChannelId).catch(() => null))
    : null;

  const voiceChannel = saved?.voiceChannelId
    ? (guild.channels.cache.get(saved.voiceChannelId) || await guild.channels.fetch(saved.voiceChannelId).catch(() => null))
    : null;

  if (!memberChannel || !voiceChannel) return { memberChannel: null, voiceChannel: null };

  return {
    memberChannel,
    voiceChannel,
  };
}

async function updateCounterMessage(guild, categoryId, currentVoiceState) {
  if (!guild) return;
  try {
    await guild.members.fetch().catch(() => {});
  } catch {}

  const { memberChannel, voiceChannel } = await ensureCounterChannels(guild, categoryId);
  if (!memberChannel && !voiceChannel) return;

  const counts = getCounterCounts(guild, currentVoiceState);
  const saved = getCounter(guild.id);

  if (memberChannel) {
    await memberChannel.setName(`${EMOJIS.people}・Members : ${counts.members}`).catch(() => {});
    await memberChannel.permissionOverwrites.edit(guild.id, { Connect: false }).catch(() => {});
  }
  if (voiceChannel) {
    await voiceChannel.setName(`${EMOJIS.speaker}・In Voice : ${counts.voice}`).catch(() => {});
    await voiceChannel.permissionOverwrites.edit(guild.id, { Connect: false }).catch(() => {});
  }

  if (saved && memberChannel?.id && voiceChannel?.id) {
    setCounter(guild.id, memberChannel.id, voiceChannel.id);
  }
}

function startCounterRefreshLoop(client) {
  if (!client || refreshTimer) return;
  refreshTimer = setInterval(async () => {
    try {
      for (const guild of client.guilds.cache.values()) {
        await updateCounterMessage(guild).catch(() => {});
      }
    } catch {}
  }, COUNTER_REFRESH_MS);
}

module.exports = {
  getCounter,
  setCounter,
  clearCounter,
  getCounterCounts,
  ensureCounterChannels,
  updateCounterMessage,
  startCounterRefreshLoop,
  COUNTER_REFRESH_MS,
};
