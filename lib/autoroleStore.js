'use strict';

const db = require('./db');

function ensure() {
  const d = db.getData();
  if (!d.autoroles || typeof d.autoroles !== 'object') d.autoroles = {};
  // Migrate old single-value entries to arrays
  for (const gid of Object.keys(d.autoroles)) {
    if (typeof d.autoroles[gid] === 'string') {
      d.autoroles[gid] = [d.autoroles[gid]];
    }
  }
  return d;
}

function getAll() {
  return { ...ensure().autoroles };
}

/** Returns array of role IDs for the guild (empty array if none) */
function getForGuild(guildId) {
  return [...(ensure().autoroles[guildId] || [])];
}

/** Add a role to the autorole list. Returns false if already present. */
function addForGuild(guildId, roleId) {
  const d = ensure();
  if (!d.autoroles[guildId]) d.autoroles[guildId] = [];
  if (d.autoroles[guildId].includes(roleId)) return false;
  d.autoroles[guildId].push(roleId);
  db.save();
  return true;
}

/** Remove a specific role from the autorole list. Returns false if not found. */
function removeFromGuild(guildId, roleId) {
  const d = ensure();
  if (!d.autoroles[guildId]) return false;
  const before = d.autoroles[guildId].length;
  d.autoroles[guildId] = d.autoroles[guildId].filter(id => id !== roleId);
  if (d.autoroles[guildId].length === before) return false;
  if (d.autoroles[guildId].length === 0) delete d.autoroles[guildId];
  db.save();
  return true;
}

/** Clear ALL autoroles for a guild. */
function clearForGuild(guildId) {
  const d = ensure();
  const had = !!(d.autoroles[guildId] && d.autoroles[guildId].length);
  delete d.autoroles[guildId];
  if (had) db.save();
  return had;
}

module.exports = { getAll, getForGuild, addForGuild, removeFromGuild, clearForGuild };
