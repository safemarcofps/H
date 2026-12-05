'use strict';

const { AsyncLocalStorage } = require('node:async_hooks');
const extras = require('./extras');

const guildContext = new AsyncLocalStorage();

function runWithGuildId(guildId, callback) {
  const current = guildContext.getStore() || {};
  return guildContext.run({ ...current, guildId: guildId || null }, callback);
}

function getGuildId() {
  return guildContext.getStore()?.guildId || null;
}

function runWithCommandName(commandName, callback) {
  const current = guildContext.getStore() || {};
  return guildContext.run({
    ...current,
    commandName: commandName ? String(commandName).toLowerCase() : null,
  }, callback);
}

function getCommandName() {
  return guildContext.getStore()?.commandName || null;
}

function getConfiguredAccentColor(guildId = getGuildId()) {
  if (!guildId) return null;
  const color = extras.getTheme(guildId);
  return Number.isInteger(color) && color >= 0 && color <= 0xffffff ? color : null;
}

module.exports = {
  runWithGuildId,
  getGuildId,
  runWithCommandName,
  getCommandName,
  getConfiguredAccentColor,
};
