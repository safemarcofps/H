'use strict';

const fs = require('fs');
const path = require('path');

const ALIAS_RE = /^[a-z0-9_-]{1,32}$/;
const RESERVED_ALIASES = new Set(['__proto__', 'prototype', 'constructor']);

function getCommandFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...getCommandFiles(entryPath));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(entryPath);
  }
  return files;
}

function loadToroCommands(client, directory, logger = console) {
  const report = { loaded: 0, collisions: [], failures: [], invalid: [], aliases: 0 };
  const loadedCommands = [];

  for (const file of getCommandFiles(directory)) {
    const relativePath = path.relative(directory, file);
    let command;
    try {
      command = require(file);
    } catch (error) {
      report.failures.push({ file: relativePath, error });
      continue;
    }

    const name = typeof command?.name === 'string' ? command.name.trim().toLowerCase() : '';
    if (!name || typeof command.execute !== 'function') {
      report.invalid.push(relativePath);
      continue;
    }

    if (client.commands.has(name)) {
      report.collisions.push({ file: relativePath, name });
      continue;
    }

    client.commands.set(name, command);
    client.commandCategories.set(
      name,
      command.category || `Toro / ${path.relative(directory, path.dirname(file)).split(path.sep)[0] || 'general'}`,
    );
    loadedCommands.push(command);
    report.loaded += 1;
  }

  if (!client.commandAliases) client.commandAliases = new Map();
  for (const command of loadedCommands) {
    if (!Array.isArray(command.aliases)) continue;
    for (const value of command.aliases) {
      if (typeof value !== 'string') continue;
      const alias = value.trim().toLowerCase();
      if (!ALIAS_RE.test(alias) || RESERVED_ALIASES.has(alias) || client.commands.has(alias)) continue;
      if (client.commandAliases.has(alias)) continue;
      client.commandAliases.set(alias, command.name.toLowerCase());
      report.aliases += 1;
    }
  }

  if (report.failures.length) {
    const failuresByReason = new Map();
    for (const failure of report.failures) {
      const reason = failure.error.message;
      if (!failuresByReason.has(reason)) failuresByReason.set(reason, []);
      failuresByReason.get(reason).push(failure.file);
    }
    logger.error(`[Toro command loader] Failed to load ${report.failures.length} module(s):`);
    for (const [reason, files] of failuresByReason) {
      logger.error(`  ${reason}\n    ${files.join('\n    ')}`);
    }
  }
  if (report.invalid.length) {
    logger.error(`[Toro command loader] Ignored ${report.invalid.length} module(s) without a name and execute(message, args) export: ${report.invalid.join(', ')}`);
  }
  if (report.collisions.length) {
    logger.warn(`[Toro command loader] Kept Herox command(s) for ${report.collisions.map(item => `${item.name} (${item.file})`).join(', ')}`);
  }
  logger.info(`[Toro command loader] Registered ${report.loaded} command(s) and ${report.aliases} built-in alias(es).`);

  return report;
}

function loadToroSlashCommands(client, directory, logger = console) {
  const report = { loaded: 0, collisions: [], failures: [], invalid: [] };
  if (!client.slashCommands) client.slashCommands = new Map();

  for (const file of getCommandFiles(directory)) {
    const relativePath = path.relative(directory, file);
    let command;
    try {
      command = require(file);
    } catch (error) {
      report.failures.push({ file: relativePath, error });
      continue;
    }

    const name = typeof command?.name === 'string' ? command.name.trim().toLowerCase() : '';
    let dataName = '';
    try {
      const data = typeof command?.data?.toJSON === 'function' ? command.data.toJSON() : command?.data;
      dataName = typeof data?.name === 'string' ? data.name.toLowerCase() : '';
    } catch (error) {
      report.failures.push({ file: relativePath, error });
      continue;
    }
    if (!name || name !== dataName || typeof command.execute !== 'function' || !command.data || typeof command.data !== 'object') {
      report.invalid.push(relativePath);
      continue;
    }

    const heroxCommand = client.commands.get(name);
    if (client.slashCommands.has(name) || (heroxCommand && heroxCommand.data)) {
      report.collisions.push({ file: relativePath, name });
      continue;
    }

    client.slashCommands.set(name, command);
    report.loaded += 1;
  }

  if (report.failures.length) {
    logger.error(`[Toro slash loader] Failed to load ${report.failures.length} module(s):`);
    for (const failure of report.failures) {
      logger.error(`  ${failure.error.message}\n    ${failure.file}`);
    }
  }
  if (report.invalid.length) {
    logger.error(`[Toro slash loader] Ignored ${report.invalid.length} invalid module(s): ${report.invalid.join(', ')}`);
  }
  if (report.collisions.length) {
    logger.warn(`[Toro slash loader] Kept Herox slash command(s) for ${report.collisions.map((item) => `${item.name} (${item.file})`).join(', ')}`);
  }
  logger.info(`[Toro slash loader] Registered ${report.loaded} slash command(s).`);

  return report;
}

module.exports = { loadToroCommands, loadToroSlashCommands };
