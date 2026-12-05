'use strict';

const db = require('./db');

function getMappings(guildId) {
  const data = db.getData();
  if (!data.guildEmojiMappings || typeof data.guildEmojiMappings !== 'object' || Array.isArray(data.guildEmojiMappings)) {
    data.guildEmojiMappings = {};
  }
  if (!data.guildEmojiMappings[guildId] || typeof data.guildEmojiMappings[guildId] !== 'object' || Array.isArray(data.guildEmojiMappings[guildId])) {
    data.guildEmojiMappings[guildId] = {};
  }
  return data.guildEmojiMappings[guildId];
}

function replaceMappings(guildId, mappings) {
  const data = db.getData();
  if (!data.guildEmojiMappings || typeof data.guildEmojiMappings !== 'object' || Array.isArray(data.guildEmojiMappings)) {
    data.guildEmojiMappings = {};
  }
  data.guildEmojiMappings[guildId] = { ...mappings };
  db.save();
}

function replaceInText(guildId, text) {
  if (!guildId || typeof text !== 'string') return text;
  const mappings = getMappings(guildId);
  return text.replace(/<a?:([A-Za-z0-9_]{2,32}):\d{15,21}>/g, (original, name) => mappings[name] || original);
}

module.exports = {
  getMappings,
  replaceMappings,
  replaceInText,
};
