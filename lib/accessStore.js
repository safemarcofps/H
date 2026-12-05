'use strict';

const db = require('./db');
const { defaultPrefix } = require('../utils/defaultPrefix');

const OWNER_IDS = [process.env.OWNER_IDS, process.env.OWNER_ID, process.env.ADMIN_ID]
  .filter(Boolean)
  .join(',')
  .split(',')
  .map(id => id.trim())
  .filter(Boolean);
const OWNER_ID = OWNER_IDS[0];
const DEFAULT_PREFIX = defaultPrefix();

function ensure() {
  const d = db.getData();
  if (!Array.isArray(d.whitelist)) d.whitelist = [];
  if (!Array.isArray(d.blacklist)) d.blacklist = [];
  if (typeof d.prefix !== 'string' || !d.prefix) d.prefix = DEFAULT_PREFIX;
  return d;
}

function getWhitelist() {
  return [...ensure().whitelist];
}

function getBlacklist() {
  return [...ensure().blacklist];
}

function isOwner(userId) {
  return OWNER_IDS.includes(userId);
}

function isWhitelisted(userId) {
  return ensure().whitelist.includes(userId);
}

function isBlacklisted(userId) {
  return ensure().blacklist.includes(userId);
}

function addWhitelist(userId) {
  const d = ensure();
  if (d.whitelist.includes(userId)) return false;
  d.whitelist.push(userId);
  d.blacklist = d.blacklist.filter(id => id !== userId);
  db.save();
  return true;
}

function removeWhitelist(userId) {
  const d = ensure();
  const before = d.whitelist.length;
  d.whitelist = d.whitelist.filter(id => id !== userId);
  if (d.whitelist.length === before) return false;
  db.save();
  return true;
}

function addBlacklist(userId) {
  const d = ensure();
  if (d.blacklist.includes(userId)) return false;
  d.blacklist.push(userId);
  d.whitelist = d.whitelist.filter(id => id !== userId);
  db.save();
  return true;
}

function removeBlacklist(userId) {
  const d = ensure();
  const before = d.blacklist.length;
  d.blacklist = d.blacklist.filter(id => id !== userId);
  if (d.blacklist.length === before) return false;
  db.save();
  return true;
}

function getPrefix() {
  return ensure().prefix || DEFAULT_PREFIX;
}

function setPrefix(newPrefix) {
  const d = ensure();
  d.prefix = String(newPrefix);
  db.save();
  return d.prefix;
}

function reload() {
  db.reload();
}

module.exports = {
  OWNER_ID,
  OWNER_IDS,
  isOwner,
  isWhitelisted,
  isBlacklisted,
  getWhitelist,
  getBlacklist,
  addWhitelist,
  removeWhitelist,
  addBlacklist,
  removeBlacklist,
  getPrefix,
  setPrefix,
  reload,
};
