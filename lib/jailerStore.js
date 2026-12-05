'use strict';

const fs = require('fs');
const path = require('path');
const dbPath = path.join(__dirname, '../data/jailer.json');

let store = {};

function load() {
  if (fs.existsSync(dbPath)) {
    try {
      store = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    } catch (e) {
      console.error('[jailerStore] load error:', e);
    }
  }
}

function save() {
  try {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(dbPath, JSON.stringify(store, null, 2), 'utf8');
  } catch (e) {
    console.error('[jailerStore] save error:', e);
  }
}

function getJailerRoles(guildId) {
  return store[guildId] || [];
}

function addJailerRole(guildId, roleId) {
  if (!store[guildId]) store[guildId] = [];
  if (!store[guildId].includes(roleId)) {
    store[guildId].push(roleId);
    save();
  }
}

function removeJailerRole(guildId, roleId) {
  if (!store[guildId]) return false;
  const idx = store[guildId].indexOf(roleId);
  if (idx > -1) {
    store[guildId].splice(idx, 1);
    save();
    return true;
  }
  return false;
}

function isJailer(guildId, member) {
  const roles = getJailerRoles(guildId);
  if (!roles || roles.length === 0) return false;
  return member.roles.cache.some(r => roles.includes(r.id));
}

load();

module.exports = {
  getJailerRoles,
  addJailerRole,
  removeJailerRole,
  isJailer,
};
