'use strict';

const db = require('./db');

function ensureGuild(guildId) {
  const d = db.getData();
  if (!d.jail) d.jail = {};
  if (!d.jail[guildId]) d.jail[guildId] = { role: null, logChannel: null, prisoners: {} };
  if (!d.jail[guildId].prisoners) d.jail[guildId].prisoners = {};
  return d.jail[guildId];
}

module.exports = {
  getConfig(guildId) {
    return ensureGuild(guildId);
  },
  setRole(guildId, roleId) {
    const cfg = ensureGuild(guildId);
    cfg.role = roleId;
    db.save();
  },
  setLogChannel(guildId, channelId) {
    const cfg = ensureGuild(guildId);
    cfg.logChannel = channelId;
    db.save();
  },
  recordJail(guildId, userId, payload) {
    const cfg = ensureGuild(guildId);
    cfg.prisoners[userId] = payload;
    db.save();
  },
  releaseJail(guildId, userId) {
    const cfg = ensureGuild(guildId);
    const prev = cfg.prisoners[userId] || null;
    delete cfg.prisoners[userId];
    db.save();
    return prev;
  },
  getPrisoner(guildId, userId) {
    return ensureGuild(guildId).prisoners[userId] || null;
  },
};
