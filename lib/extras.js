'use strict';

const db = require('./db');

function root() {
  const raw = db.getData();
  if (!raw.warns) raw.warns = {};
  if (!raw.afk) raw.afk = {};
  if (!raw.marriage) raw.marriage = {};
  if (!raw.serverCfg) raw.serverCfg = {};
  if (!raw.roleManagers) raw.roleManagers = {};
  if (!raw.noPrefix) raw.noPrefix = {};
  if (!raw.verificators) raw.verificators = {};
  if (!raw.theme) raw.theme = {};
  if (!raw.voiceJoins) raw.voiceJoins = {};
  if (!raw.invites) raw.invites = {};
  if (!raw.inviteCounts) raw.inviteCounts = {};
  if (!raw.inviteLogs) raw.inviteLogs = {};
  if (!raw.applyCfg) raw.applyCfg = {};
  if (!raw.softbans) raw.softbans = {};
  if (!raw.serverNoPrefix) raw.serverNoPrefix = {};
  if (!raw.verificatorRoles) raw.verificatorRoles = {};
  if (!raw.verifications) raw.verifications = {};
  if (!raw.ticketCfg) raw.ticketCfg = {};
  if (!raw.tickets) raw.tickets = {};
  if (!raw.jointrackLogs) raw.jointrackLogs = {};
  if (!raw.alerts) raw.alerts = {};
  return raw;
}

function ensureGuild(section, gid) {
  const r = root();
  if (!r[section][gid]) r[section][gid] = (section === 'verificators') ? [] : {};
  return r[section][gid];
}

function addWarn(gid, uid, reason, by) {
  const g = ensureGuild('warns', gid);
  if (!g[uid]) g[uid] = [];
  const entry = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), reason, by, at: Date.now() };
  g[uid].push(entry);
  db.save();
  return entry;
}
function removeWarn(gid, uid, warnId) {
  const g = ensureGuild('warns', gid);
  if (!g[uid]) return false;
  const before = g[uid].length;
  g[uid] = g[uid].filter(w => w.id !== warnId);
  db.save();
  return g[uid].length < before;
}
function getWarns(gid, uid) {
  const g = ensureGuild('warns', gid);
  return g[uid] || [];
}
function clearWarns(gid, uid) {
  const g = ensureGuild('warns', gid);
  const had = (g[uid] || []).length;
  delete g[uid];
  db.save();
  return had;
}

function addAlert(gid, uid, message, by, alertId) {
  const g = ensureGuild('alerts', gid);
  if (!g[uid]) g[uid] = [];
  const entry = {
    id: alertId || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).toUpperCase().slice(-8),
    message,
    by,
    at: Date.now(),
  };
  g[uid].push(entry);
  db.save();
  return entry;
}
function getAlerts(gid, uid) {
  const g = ensureGuild('alerts', gid);
  return g[uid] || [];
}
function getAllAlerts(gid) {
  const g = ensureGuild('alerts', gid);
  const out = [];
  for (const [uid, list] of Object.entries(g)) {
    for (const a of list || []) out.push({ uid, ...a });
  }
  out.sort((a, b) => (b.at || 0) - (a.at || 0));
  return out;
}

function setAfk(gid, uid, reason) {
  const g = ensureGuild('afk', gid);
  g[uid] = { reason: reason || 'AFK', since: Date.now() };
  db.save();
}
function clearAfk(gid, uid) {
  const g = ensureGuild('afk', gid);
  if (!g[uid]) return null;
  const prev = g[uid];
  delete g[uid];
  db.save();
  return prev;
}
function getAfk(gid, uid) {
  const g = ensureGuild('afk', gid);
  return g[uid] || null;
}

function marry(gid, a, b) {
  const g = ensureGuild('marriage', gid);
  if (g[a] || g[b]) return false;
  const since = Date.now();
  g[a] = { partner: b, since };
  g[b] = { partner: a, since };
  db.save();
  return true;
}
function divorce(gid, uid) {
  const g = ensureGuild('marriage', gid);
  if (!g[uid]) return null;
  const partner = g[uid].partner;
  delete g[uid];
  if (partner && g[partner]) delete g[partner];
  db.save();
  return partner;
}
function getMarriage(gid, uid) {
  const g = ensureGuild('marriage', gid);
  return g[uid] || null;
}
function getFamily(gid, uid) {
  const visited = new Set();
  const queue = [uid];
  while (queue.length) {
    const cur = queue.shift();
    if (visited.has(cur)) continue;
    visited.add(cur);
    const m = getMarriage(gid, cur);
    if (m && m.partner) queue.push(m.partner);
  }
  return [...visited];
}

function getCfg(gid) {
  const r = root();
  if (!r.serverCfg[gid]) r.serverCfg[gid] = {};
  return r.serverCfg[gid];
}
function setCfg(gid, patch) {
  const cur = getCfg(gid);
  Object.assign(cur, patch);
  db.save();
}

function addRoleManager(gid, uid, roleId) {
  const g = ensureGuild('roleManagers', gid);
  if (!g[uid]) g[uid] = [];
  if (g[uid].includes(roleId)) return false;
  g[uid].push(roleId);
  db.save();
  return true;
}
function removeRoleManager(gid, uid, roleId) {
  const g = ensureGuild('roleManagers', gid);
  if (!g[uid]) return false;
  const before = g[uid].length;
  g[uid] = g[uid].filter(r => r !== roleId);
  if (g[uid].length === before) return false;
  if (!g[uid].length) delete g[uid];
  db.save();
  return true;
}
function getRoleManagers(gid, uid) {
  const g = ensureGuild('roleManagers', gid);
  return g[uid] || [];
}
function canManageRole(gid, uid, roleId) {
  return getRoleManagers(gid, uid).includes(roleId);
}

function addNoPrefix(gid, uid, cmd) {
  const g = ensureGuild('noPrefix', gid);
  if (!g[uid]) g[uid] = [];
  if (g[uid].includes(cmd)) return false;
  g[uid].push(cmd);
  db.save();
  return true;
}
function removeNoPrefix(gid, uid, cmd) {
  const g = ensureGuild('noPrefix', gid);
  if (!g[uid]) return false;
  const before = g[uid].length;
  g[uid] = g[uid].filter(c => c !== cmd);
  if (g[uid].length === before) return false;
  if (!g[uid].length) delete g[uid];
  db.save();
  return true;
}
function getNoPrefix(gid, uid) {
  const g = ensureGuild('noPrefix', gid);
  return g[uid] || [];
}

function addVerificator(gid, uid) {
  const arr = ensureGuild('verificators', gid);
  if (arr.includes(uid)) return false;
  arr.push(uid);
  db.save();
  return true;
}
function removeVerificator(gid, uid) {
  const r = root();
  const arr = r.verificators[gid] || [];
  const before = arr.length;
  r.verificators[gid] = arr.filter(id => id !== uid);
  if (r.verificators[gid].length === before) return false;
  db.save();
  return true;
}
function getVerificators(gid) {
  const arr = ensureGuild('verificators', gid);
  return [...arr];
}
function isVerificator(gid, uid) {
  return getVerificators(gid).includes(uid);
}

function getTheme(gid) {
  return root().theme[gid] ?? null;
}
function setTheme(gid, colorInt) {
  root().theme[gid] = colorInt;
  db.save();
}
function clearTheme(gid) {
  delete root().theme[gid];
  db.save();
}

function voiceJoin(gid, uid) {
  const r = root();
  if (!r.voiceJoins[gid]) r.voiceJoins[gid] = {};
  if (!r.voiceJoins[gid][uid]) r.voiceJoins[gid][uid] = { lastJoin: 0, totalSeconds: 0, sessions: 0 };
  r.voiceJoins[gid][uid].lastJoin = Date.now();
  r.voiceJoins[gid][uid].sessions += 1;
  db.save();
}
function voiceLeave(gid, uid) {
  const r = root();
  if (!r.voiceJoins[gid] || !r.voiceJoins[gid][uid]) return 0;
  const e = r.voiceJoins[gid][uid];
  if (!e.lastJoin) return 0;
  const seconds = Math.floor((Date.now() - e.lastJoin) / 1000);
  e.totalSeconds += seconds;
  e.lastJoin = 0;
  db.save();
  return seconds;
}
function getVoiceStat(gid, uid) {
  const r = root();
  return (r.voiceJoins[gid] && r.voiceJoins[gid][uid]) || { totalSeconds: 0, sessions: 0, lastJoin: 0 };
}
function getTopVoice(gid, limit = 10) {
  const g = root().voiceJoins[gid] || {};
  return Object.entries(g)
    .map(([uid, v]) => ({ uid, ...v }))
    .sort((a, b) => b.totalSeconds - a.totalSeconds)
    .slice(0, limit);
}

function setInviteSnapshot(gid, code, info) {
  const r = root();
  if (!r.invites[gid]) r.invites[gid] = {};
  r.invites[gid][code] = info;
  db.save();
}
function getInviteSnapshot(gid) {
  return root().invites[gid] || {};
}
function deleteInviteSnapshot(gid, code) {
  const r = root();
  if (!r.invites[gid]) return;
  delete r.invites[gid][code];
  db.save();
}
function bumpInvite(gid, inviterId) {
  const r = root();
  if (!r.inviteCounts[gid]) r.inviteCounts[gid] = {};
  r.inviteCounts[gid][inviterId] = (r.inviteCounts[gid][inviterId] || 0) + 1;
  db.save();
}
function getInviteCount(gid, uid) {
  const r = root();
  return (r.inviteCounts[gid] && r.inviteCounts[gid][uid]) || 0;
}
function getTopInvites(gid, limit = 10) {
  const g = root().inviteCounts[gid] || {};
  return Object.entries(g)
    .map(([uid, count]) => ({ uid, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}
function setInviteLog(gid, channelId) {
  root().inviteLogs[gid] = channelId;
  db.save();
}
function getInviteLog(gid) {
  return root().inviteLogs[gid] || null;
}

function setApplyChannel(gid, channelId) {
  const r = root();
  if (!r.applyCfg[gid]) r.applyCfg[gid] = {};
  r.applyCfg[gid].channelId = channelId;
  r.applyCfg[gid].reviewChannel = channelId;
  db.save();
}
function getApplyChannel(gid) {
  const r = root();
  return r.applyCfg[gid]?.reviewChannel || r.applyCfg[gid]?.channelId || null;
}
function setApplyConfig(gid, panelChannelId, reviewChannelId) {
  root().applyCfg[gid] = { panelChannel: panelChannelId, reviewChannel: reviewChannelId, channelId: reviewChannelId };
  db.save();
}
function getApplyPanelChannel(gid) {
  return root().applyCfg[gid]?.panelChannel || null;
}
function getApplyReviewChannel(gid) {
  const r = root();
  return r.applyCfg[gid]?.reviewChannel || r.applyCfg[gid]?.channelId || null;
}

function setServerNoPrefix(gid, on) {
  root().serverNoPrefix[gid] = !!on;
  db.save();
}
function getServerNoPrefix(gid) {
  return !!root().serverNoPrefix[gid];
}

function addVerificatorRole(gid, roleId) {
  const r = root();
  if (!r.verificatorRoles[gid]) r.verificatorRoles[gid] = [];
  if (r.verificatorRoles[gid].includes(roleId)) return false;
  r.verificatorRoles[gid].push(roleId);
  db.save();
  return true;
}
function removeVerificatorRole(gid, roleId) {
  const r = root();
  if (!r.verificatorRoles[gid]) return false;
  const before = r.verificatorRoles[gid].length;
  r.verificatorRoles[gid] = r.verificatorRoles[gid].filter(x => x !== roleId);
  if (r.verificatorRoles[gid].length === before) return false;
  db.save();
  return true;
}
function getVerificatorRoles(gid) {
  return [...(root().verificatorRoles[gid] || [])];
}
function memberIsVerificator(gid, member) {
  if (!member) return false;
  const roles = getVerificatorRoles(gid);
  if (!roles.length) return false;
  return roles.some(r => member.roles.cache.has(r));
}

function recordVerification(gid, uid, byId, roleName) {
  const r = root();
  if (!r.verifications[gid]) r.verifications[gid] = {};
  r.verifications[gid][uid] = { verifiedBy: byId, verifiedAt: Date.now(), role: roleName || 'Verified' };
  db.save();
}
function getVerification(gid, uid) {
  const r = root();
  return (r.verifications[gid] && r.verifications[gid][uid]) || null;
}

function recordSoftban(gid, uid, reason, by) {
  const r = root();
  if (!r.softbans[gid]) r.softbans[gid] = [];
  const entry = { userId: uid, reason, by, at: Date.now() };
  r.softbans[gid].push(entry);
  db.save();
  return entry;
}
function getSoftbans(gid) {
  return root().softbans[gid] || [];
}

function setJointrackLog(gid, channelId) {
  root().jointrackLogs[gid] = channelId;
  db.save();
}
function getJointrackLog(gid) {
  return root().jointrackLogs[gid] || null;
}

function getTicketCfg(gid) {
  const r = root();
  if (!r.ticketCfg[gid]) r.ticketCfg[gid] = { category: null, panelChannel: null, supportRoles: [], counter: 0 };
  if (!r.ticketCfg[gid].supportRoles) r.ticketCfg[gid].supportRoles = [];
  return r.ticketCfg[gid];
}
function setTicketCfg(gid, patch) {
  const cur = getTicketCfg(gid);
  Object.assign(cur, patch);
  db.save();
}
function addSupportRole(gid, roleId) {
  const cfg = getTicketCfg(gid);
  if (cfg.supportRoles.includes(roleId)) return false;
  cfg.supportRoles.push(roleId);
  db.save();
  return true;
}
function removeSupportRole(gid, roleId) {
  const cfg = getTicketCfg(gid);
  const before = cfg.supportRoles.length;
  cfg.supportRoles = cfg.supportRoles.filter(r => r !== roleId);
  if (cfg.supportRoles.length === before) return false;
  db.save();
  return true;
}
function nextTicketNumber(gid) {
  const cfg = getTicketCfg(gid);
  cfg.counter = (cfg.counter || 0) + 1;
  db.save();
  return cfg.counter;
}
function setTicket(gid, channelId, info) {
  const r = root();
  if (!r.tickets[gid]) r.tickets[gid] = {};
  r.tickets[gid][channelId] = info;
  db.save();
}
function getTicket(gid, channelId) {
  const r = root();
  return (r.tickets[gid] && r.tickets[gid][channelId]) || null;
}
function updateTicket(gid, channelId, patch) {
  const t = getTicket(gid, channelId);
  if (!t) return null;
  Object.assign(t, patch);
  db.save();
  return t;
}
function deleteTicket(gid, channelId) {
  const r = root();
  if (r.tickets[gid]) {
    delete r.tickets[gid][channelId];
    db.save();
  }
}
function findUserTickets(gid, userId) {
  const out = [];
  const map = root().tickets[gid] || {};
  for (const [channelId, info] of Object.entries(map)) {
    if (info && info.userId === userId) out.push({ channelId, ...info });
  }
  return out;
}

module.exports = {
  addWarn, removeWarn, getWarns, clearWarns,
  addAlert, getAlerts, getAllAlerts,
  setAfk, clearAfk, getAfk,
  marry, divorce, getMarriage, getFamily,
  getCfg, setCfg,
  addRoleManager, removeRoleManager, getRoleManagers, canManageRole,
  addNoPrefix, removeNoPrefix, getNoPrefix,
  addVerificator, removeVerificator, getVerificators, isVerificator,
  getTheme, setTheme, clearTheme,
  voiceJoin, voiceLeave, getVoiceStat, getTopVoice,
  setInviteSnapshot, getInviteSnapshot, deleteInviteSnapshot,
  bumpInvite, getInviteCount, getTopInvites,
  setInviteLog, getInviteLog,
  setApplyChannel, getApplyChannel,
  setApplyConfig, getApplyPanelChannel, getApplyReviewChannel,
  setServerNoPrefix, getServerNoPrefix,
  addVerificatorRole, removeVerificatorRole, getVerificatorRoles, memberIsVerificator,
  recordVerification, getVerification,
  recordSoftban, getSoftbans,
  setJointrackLog, getJointrackLog,
  getTicketCfg, setTicketCfg, addSupportRole, removeSupportRole,
  nextTicketNumber, setTicket, getTicket, updateTicket, deleteTicket, findUserTickets,
};
