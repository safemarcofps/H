'use strict';

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const {
  Client,
  Collection,
  GatewayIntentBits,
  MessageFlags,
  Options,
  Partials,
  SlashCommandBuilder,
} = require('discord.js');
const { runWithGuildId } = require('./lib/replyContext');
const { buildResponseContainer } = require('./lib/v2');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildWebhooks,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildExpressions,
    GatewayIntentBits.GuildIntegrations,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildScheduledEvents,
    GatewayIntentBits.AutoModerationConfiguration,
    GatewayIntentBits.AutoModerationExecution,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.GuildMember, Partials.ThreadMember],
  rest: { timeout: 30_000 },
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager: 50,
    PresenceManager: 200,
    GuildMemberManager: 200,
    UserManager: 200,
    ThreadManager: 25,
    GuildScheduledEventManager: 0,
    GuildStickerManager: 0,
    GuildInviteManager: 0,
  }),
  sweepers: {
    ...Options.DefaultSweeperSettings,
    messages: { interval: 600, lifetime: 1800 },
    users: { interval: 3600, filter: () => (user) => user.id !== user.client.user.id },
    guildMembers: {
      interval: 1800,
      filter: () => (member) => member.id !== member.client.user.id && !member.voice?.channelId,
    },
    threads: { interval: 3600, lifetime: 14400 },
  },
});

client.commands = new Collection();
client.commandCategories = new Map();
client.aliases = new Collection();
client.commandAliases = client.aliases;
client.slashCommands = new Collection();
client.slashCategories = new Map();
const commandsPath = path.join(__dirname, 'commands');
function loadCommands(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      loadCommands(entryPath);
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith('.js')) continue;

    const cmd = require(entryPath);
    if (cmd && cmd.name && typeof cmd.execute === 'function') {
      client.commands.set(cmd.name.toLowerCase(), cmd);
      client.commandCategories.set(
        cmd.name.toLowerCase(),
        path.relative(commandsPath, path.dirname(entryPath)).split(path.sep)[0] || 'general',
      );
    }
  }
}
loadCommands(commandsPath);
for (const command of client.commands.values()) {
  if (!Array.isArray(command.aliases)) continue;
  for (const alias of command.aliases) {
    if (typeof alias !== 'string') continue;
    const key = alias.trim().toLowerCase();
    if (key && !client.commands.has(key) && !client.aliases.has(key)) client.aliases.set(key, command.name.toLowerCase());
  }
}

for (const command of client.commands.values()) {
  if (!command.data || typeof command.executeSlash !== 'function') continue;
  const data = typeof command.data.toJSON === 'function' ? command.data.toJSON() : command.data;
  if (!data.name || client.slashCommands.has(data.name)) continue;
  client.slashCommands.set(data.name, {
    name: data.name,
    data: command.data,
    execute: (interaction) => command.executeSlash(interaction, client),
  });
}

const slashPath = path.join(__dirname, 'slash');
function loadSlashCommands(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      loadSlashCommands(entryPath);
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
    const command = require(entryPath);
    const name = typeof command?.name === 'string' ? command.name.toLowerCase() : '';
    const data = typeof command?.data?.toJSON === 'function' ? command.data.toJSON() : command?.data;
    if (!name || name !== data?.name || typeof command.execute !== 'function') {
      console.error(`[slash loader] Ignored invalid command module: ${path.relative(slashPath, entryPath)}`);
      continue;
    }
    client.slashCommands.set(name, command);
    client.slashCategories.set(
      name,
      path.relative(slashPath, path.dirname(entryPath)).split(path.sep)[0] || 'slash',
    );
  }
}
loadSlashCommands(slashPath);

if (!client.slashCommands.has('ping')) {
  client.slashCommands.set('ping', {
    name: 'ping',
    data: new SlashCommandBuilder().setName('ping').setDescription('Check if the bot is online.'),
    async execute(interaction) {
      return interaction.reply({
        components: [buildResponseContainer('ping', { body: `**API latency:** ${Math.round(client.ws.ping)}ms` })],
        flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral],
      });
    },
  });
}

require('./utils/runtime/customButton').install();
require('./handlers/security/logs').registerLogs(client);
require('./handlers/security/inviteTracker').registerInviteTracker(client);
require('./handlers/slashRuntime').register(client);
require('./handlers/security/protection').registerProtection(client);
require('./handlers/voice/tempvoice').registerTempVoice(client);
require('./models/enforcement/modTools').registerSnipe(client);
require('./models/settings/theme').installTheme();

const eventsPath = path.join(__dirname, 'events');
for (const file of fs.readdirSync(eventsPath).filter(f => f.endsWith('.js'))) {
  const mod = require(path.join(eventsPath, file));
  const entries = Array.isArray(mod) ? mod : [mod];
  for (const evt of entries) {
    if (!evt || typeof evt.name !== 'string' || typeof evt.execute !== 'function') {
      console.error(`[event loader] Ignored invalid event module: ${file}`);
      continue;
    }
    const handler = (...args) => {
      const guildId = args.find(arg => arg?.guild?.id)?.guild.id || null;
      return runWithGuildId(guildId, () => evt.execute(...args, client));
    };
    if (evt.once) client.once(evt.name, handler);
    else client.on(evt.name, handler);
  }
}

client.on('error', (e) => console.error('[client error]', e));
process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));

async function startBot() {
  try {
    const toroDb = require('./models/core/db');
    await toroDb.connect();
    await require('./models/settings/theme').loadThemes();
    await Promise.all([
      require('./models/core/blacklist').ensureLoaded(),
      require('./models/core/workmode').ensureLoaded(),
    ]);
    await client.login(process.env.DISCORD_TOKEN);
  } catch (error) {
    console.error('[startup] Failed to initialize the bot:', error);
    process.exitCode = 1;
  }
}

module.exports = { client, startBot };

if (require.main === module) {
  if (!process.env.DISCORD_TOKEN) {
    console.error('Missing DISCORD_TOKEN in .env');
    process.exitCode = 1;
  } else {
    startBot();
  }
}
