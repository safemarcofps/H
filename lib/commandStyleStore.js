'use strict';

const db = require('./db');

function getAll() {
  const data = db.getData();
  if (!data.commandStyles || typeof data.commandStyles !== 'object' || Array.isArray(data.commandStyles)) {
    data.commandStyles = {};
  }
  return data.commandStyles;
}

function get(commandName) {
  return getAll()[String(commandName).toLowerCase()] || {};
}

function set(commandName, style) {
  getAll()[String(commandName).toLowerCase()] = { ...style };
  db.save();
}

function remove(commandName) {
  const styles = getAll();
  delete styles[String(commandName).toLowerCase()];
  db.save();
}

module.exports = { getAll, get, set, remove };
