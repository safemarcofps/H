'use strict';

const fs = require('fs');
const path = require('path');
const dbPath = path.join(__dirname, '../data/twitter.json');

let store = {};

function load() {
  if (fs.existsSync(dbPath)) {
    try {
      store = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    } catch (e) {
      console.error('[twitterStore] load error:', e);
    }
  }
}

function save() {
  try {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(dbPath, JSON.stringify(store, null, 2), 'utf8');
  } catch (e) {
    console.error('[twitterStore] save error:', e);
  }
}

function setConfig(guildId, panelChannelId, twitterChannelId) {
  store[guildId] = { panelChannelId, twitterChannelId };
  save();
}

function getConfig(guildId) {
  return store[guildId] || null;
}

load();

module.exports = {
  setConfig,
  getConfig,
};
