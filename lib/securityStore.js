'use strict';

const db = require('./db');

function ensureRoot() {
  const d = db.getData();
  if (!d.security || typeof d.security !== 'object') {
    d.security = { whitelist: [], blacklist: [], guilds: {} };
  }
  if (!Array.isArray(d.security.whitelist)) d.security.whitelist = [];
  if (!Array.isArray(d.security.blacklist)) d.security.blacklist = [];
  if (!d.security.guilds || typeof d.security.guilds !== 'object') {
    d.security.guilds = {};
  }
  return d.security;
}

function ensureGuild(guildId) {
  const sec = ensureRoot();
  if (!sec.guilds[guildId]) {
    sec.guilds[guildId] = {
      antibots: false,
      antilinks: false,
      antiabuse: false,
      warns: {},
    };
  }
  const g = sec.guilds[guildId];
  if (typeof g.antibots !== 'boolean') g.antibots = false;
  if (typeof g.antilinks !== 'boolean') g.antilinks = false;
  if (typeof g.antiabuse !== 'boolean') g.antiabuse = false;
  if (!g.warns || typeof g.warns !== 'object') g.warns = {};
  return g;
}

function getGuildConfig(guildId) {
  return ensureGuild(guildId);
}

function setModule(guildId, moduleName, enabled) {
  const g = ensureGuild(guildId);
  g[moduleName] = !!enabled;
  db.save();
  return g[moduleName];
}

function getWhitelist() {
  return [...ensureRoot().whitelist];
}

function getBlacklist() {
  return [...ensureRoot().blacklist];
}

function isWhitelisted(userId) {
  return getWhitelist().includes(userId);
}

function isBlacklisted(userId) {
  return getBlacklist().includes(userId);
}

function addWhitelist(userId) {
  const sec = ensureRoot();
  if (sec.whitelist.includes(userId)) return false;
  sec.whitelist.push(userId);
  sec.blacklist = sec.blacklist.filter(id => id !== userId);
  db.save();
  return true;
}

function removeWhitelist(userId) {
  const sec = ensureRoot();
  const before = sec.whitelist.length;
  sec.whitelist = sec.whitelist.filter(id => id !== userId);
  if (sec.whitelist.length === before) return false;
  db.save();
  return true;
}

function addBlacklist(userId) {
  const sec = ensureRoot();
  if (sec.blacklist.includes(userId)) return false;
  sec.blacklist.push(userId);
  sec.whitelist = sec.whitelist.filter(id => id !== userId);
  db.save();
  return true;
}

function removeBlacklist(userId) {
  const sec = ensureRoot();
  const before = sec.blacklist.length;
  sec.blacklist = sec.blacklist.filter(id => id !== userId);
  if (sec.blacklist.length === before) return false;
  db.save();
  return true;
}

function addWarn(guildId, userId, reason) {
  const g = ensureGuild(guildId);
  if (!Array.isArray(g.warns[userId])) g.warns[userId] = [];
  g.warns[userId].push({ reason, at: new Date().toISOString() });
  db.save();
  return g.warns[userId].length;
}

function getWarns(guildId, userId) {
  const g = ensureGuild(guildId);
  return Array.isArray(g.warns[userId]) ? [...g.warns[userId]] : [];
}

function clearWarns(guildId, userId) {
  const g = ensureGuild(guildId);
  if (!g.warns[userId]) return false;
  delete g.warns[userId];
  db.save();
  return true;
}

module.exports = {
  getGuildConfig,
  setModule,
  getWhitelist,
  getBlacklist,
  isWhitelisted,
  isBlacklisted,
  addWhitelist,
  removeWhitelist,
  addBlacklist,
  removeBlacklist,
  addWarn,
  getWarns,
  clearWarns,
  MAX_WARNS: 4,
};
