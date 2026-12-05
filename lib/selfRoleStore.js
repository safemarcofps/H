'use strict';

const fs = require('fs');
const path = require('path');
const dbPath = path.join(__dirname, '../data/selfrole.json');

let store = {};

function load() {
  if (fs.existsSync(dbPath)) {
    try {
      store = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    } catch {}
  }
}

function save() {
  try {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(dbPath, JSON.stringify(store, null, 2), 'utf8');
  } catch {}
}

function _panels(guildId) {
  if (!store[guildId]) store[guildId] = { panels: [] };
  if (!store[guildId].panels) store[guildId].panels = [];
  return store[guildId].panels;
}

function addPanel(guildId, cfg) {
  const panels = _panels(guildId);
  const id = cfg.panelId || `sr_${Date.now()}`;
  const existing = panels.findIndex(p => p.panelId === id);
  if (existing >= 0) {
    panels[existing] = Object.assign({}, panels[existing], cfg, { panelId: id });
  } else {
    panels.push(Object.assign({}, cfg, { panelId: id }));
  }
  save();
  return id;
}

function getPanel(guildId, panelId) {
  const panels = _panels(guildId);
  return panels.find(p => p.panelId === panelId) || null;
}

function getPanelByChannel(guildId, channelId) {
  return _panels(guildId).filter(p => p.channelId === channelId);
}

function getAllPanels(guildId) {
  return _panels(guildId);
}

function removePanel(guildId, panelId) {
  if (!store[guildId]) return;
  store[guildId].panels = store[guildId].panels.filter(p => p.panelId !== panelId);
  save();
}

function setConfig(guildId, cfg) {
  addPanel(guildId, cfg);
}

function getConfig(guildId) {
  const panels = _panels(guildId);
  return panels.length ? panels[panels.length - 1] : null;
}

load();

module.exports = {
  addPanel,
  getPanel,
  getPanelByChannel,
  getAllPanels,
  removePanel,
  setConfig,
  getConfig,
};
