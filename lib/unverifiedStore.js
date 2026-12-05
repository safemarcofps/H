'use strict';

const db = require('./db');

function ensure() {
  const d = db.getData();
  if (!d.unverifiedRoles || typeof d.unverifiedRoles !== 'object') d.unverifiedRoles = {};
  return d;
}

/** Returns array of unverified role IDs for the guild (empty array if none) */
function getForGuild(guildId) {
  return [...(ensure().unverifiedRoles[guildId] || [])];
}

/** Add a role. Returns false if already present. */
function addForGuild(guildId, roleId) {
  const d = ensure();
  if (!d.unverifiedRoles[guildId]) d.unverifiedRoles[guildId] = [];
  if (d.unverifiedRoles[guildId].includes(roleId)) return false;
  d.unverifiedRoles[guildId].push(roleId);
  db.save();
  return true;
}

/** Remove a specific role. Returns false if not found. */
function removeFromGuild(guildId, roleId) {
  const d = ensure();
  if (!d.unverifiedRoles[guildId]) return false;
  const before = d.unverifiedRoles[guildId].length;
  d.unverifiedRoles[guildId] = d.unverifiedRoles[guildId].filter(id => id !== roleId);
  if (d.unverifiedRoles[guildId].length === before) return false;
  if (d.unverifiedRoles[guildId].length === 0) delete d.unverifiedRoles[guildId];
  db.save();
  return true;
}

/** Clear ALL unverified roles for a guild. */
function clearForGuild(guildId) {
  const d = ensure();
  const had = !!(d.unverifiedRoles[guildId] && d.unverifiedRoles[guildId].length);
  delete d.unverifiedRoles[guildId];
  if (had) db.save();
  return had;
}

module.exports = { getForGuild, addForGuild, removeFromGuild, clearForGuild };
