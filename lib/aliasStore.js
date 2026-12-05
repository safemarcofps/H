'use strict';

const db = require('./db');

const ALIAS_RE = /^[a-z0-9_-]{1,32}$/i;

function ensure() {
  const d = db.getData();
  if (!d.aliases || typeof d.aliases !== 'object' || Array.isArray(d.aliases)) {
    d.aliases = {};
  }
  return d.aliases;
}

function resolve(alias) {
  if (!alias) return null;
  const a = String(alias).toLowerCase().trim();
  const map = ensure();
  return map[a] || null;
}

function set(alias, commandName) {
  const a = String(alias || '').toLowerCase().trim();
  const c = String(commandName || '').toLowerCase().trim();
  if (!a || !c) return { ok: false, reason: 'bad-alias' };
  if (!ALIAS_RE.test(a)) return { ok: false, reason: 'bad-alias' };
  const map = ensure();
  map[a] = c;
  db.save();
  return { ok: true };
}

function remove(alias) {
  const a = String(alias || '').toLowerCase().trim();
  if (!a) return false;
  const map = ensure();
  if (!(a in map)) return false;
  delete map[a];
  db.save();
  return true;
}

function list() {
  return { ...ensure() };
}

module.exports = { resolve, set, remove, list };
