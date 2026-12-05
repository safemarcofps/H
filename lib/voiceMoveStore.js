'use strict';

const moves = new Map();

function keyOf(guildId, userId) {
  return `${guildId}:${userId}`;
}

function set(guildId, userId, move) {
  moves.set(keyOf(guildId, userId), { ...move, at: Date.now() });
}

function get(guildId, userId) {
  const key = keyOf(guildId, userId);
  const move = moves.get(key);
  if (!move || Date.now() - move.at > 10000) {
    moves.delete(key);
    return null;
  }
  return move;
}

function getLatest(guildId, type) {
  const prefix = `${guildId}:`;
  const candidates = Array.from(moves.entries())
    .filter(([key, move]) => key.startsWith(prefix) && (!type || move.type === type))
    .map(([key, move]) => ({ userId: key.slice(prefix.length), ...move }))
    .filter((move) => Date.now() - move.at <= 10000)
    .sort((left, right) => right.at - left.at);
  return candidates[0] || null;
}

module.exports = { set, get, getLatest };