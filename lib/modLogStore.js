'use strict';

const db = require('./db');

function ensure(guildId) {
  const d = db.getData();
  if (!d.modLogs) d.modLogs = {};
  if (!d.modLogs[guildId]) d.modLogs[guildId] = { category: null, channels: {} };
  if (!d.modLogs[guildId].channels) d.modLogs[guildId].channels = {};
  return d.modLogs[guildId];
}

module.exports = {
  getConfig(guildId) {
    return ensure(guildId);
  },
  setCategory(guildId, categoryId) {
    const cfg = ensure(guildId);
    cfg.category = categoryId;
    db.save();
  },
  setChannel(guildId, action, channelId) {
    const cfg = ensure(guildId);
    cfg.channels[action] = channelId;
    db.save();
  },
  getChannel(guildId, action) {
    return ensure(guildId).channels[action] || null;
  },
  reset(guildId) {
    const cfg = ensure(guildId);
    cfg.category = null;
    cfg.channels = {};
    db.save();
  },
};
