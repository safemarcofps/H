'use strict';

const db = require('./db');

function ensureGuild(guildId) {
  const d = db.getData();
  if (!d.verify) d.verify = {};
  if (!d.verify[guildId]) {
    d.verify[guildId] = { verifiedRole: null, verifiedFemaleRole: null };
  }
  const cfg = d.verify[guildId];
  if (cfg.verifiedRole === undefined) cfg.verifiedRole = null;
  if (cfg.verifiedFemaleRole === undefined) cfg.verifiedFemaleRole = null;
  return cfg;
}

module.exports = {
  getConfig(guildId) {
    return ensureGuild(guildId);
  },
  setVerifiedRole(guildId, roleId) {
    const cfg = ensureGuild(guildId);
    cfg.verifiedRole = roleId;
    db.save();
  },
  setVerifiedFemaleRole(guildId, roleId) {
    const cfg = ensureGuild(guildId);
    cfg.verifiedFemaleRole = roleId;
    db.save();
  },
};
