'use strict';

const db = require('./db');

function getGuild(guildId) {
  const data = db.getData();
  if (!data.dashboardGuilds || typeof data.dashboardGuilds !== 'object' || Array.isArray(data.dashboardGuilds)) {
    data.dashboardGuilds = {};
  }
  if (!data.dashboardGuilds[guildId] || typeof data.dashboardGuilds[guildId] !== 'object') {
    data.dashboardGuilds[guildId] = { disabledCommands: [], aliases: {} };
  }

  const config = data.dashboardGuilds[guildId];
  if (!Array.isArray(config.disabledCommands)) config.disabledCommands = [];
  if (!config.aliases || typeof config.aliases !== 'object' || Array.isArray(config.aliases)) config.aliases = {};
  return config;
}

function getConfig(guildId) {
  const config = getGuild(guildId);
  return {
    disabledCommands: [...config.disabledCommands],
    aliases: { ...config.aliases },
  };
}

function isCommandDisabled(guildId, commandName) {
  return getGuild(guildId).disabledCommands.includes(String(commandName).toLowerCase());
}

function setCommandDisabled(guildId, commandName, disabled) {
  const config = getGuild(guildId);
  const name = String(commandName).toLowerCase();
  const disabledCommands = new Set(config.disabledCommands);
  if (disabled) disabledCommands.add(name);
  else disabledCommands.delete(name);
  config.disabledCommands = [...disabledCommands];
  db.save();
}

function setAlias(guildId, alias, commandName) {
  const config = getGuild(guildId);
  config.aliases[alias] = commandName;
  db.save();
}

function removeAlias(guildId, alias) {
  const config = getGuild(guildId);
  if (!Object.hasOwn(config.aliases, alias)) return false;
  delete config.aliases[alias];
  db.save();
  return true;
}

function replaceConfig(guildId, patch) {
  const config = getGuild(guildId);
  if ('disabledCommands' in patch) config.disabledCommands = [...patch.disabledCommands];
  if ('aliases' in patch) config.aliases = { ...patch.aliases };
  db.save();
}

function resolveAlias(guildId, alias) {
  const aliases = getGuild(guildId).aliases;
  return Object.hasOwn(aliases, alias) ? aliases[alias] : null;
}

module.exports = {
  getConfig,
  isCommandDisabled,
  setCommandDisabled,
  setAlias,
  removeAlias,
  replaceConfig,
  resolveAlias,
};
