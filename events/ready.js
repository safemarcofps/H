'use strict';

const { Events, REST, Routes } = require('discord.js');
const tenor = require('../lib/tenorGifs');
const { startCounterRefreshLoop } = require('../lib/counterStore');
const { defaultPrefix } = require('../utils/defaultPrefix');
const toroClans = require('../models/economy/clans');
const { registerAzkar } = require('../handlers/setup/azkar');
const { syncEmojis, syncBotAvatarLogo } = require('../services/emojiSync');
const { syncWebhookBranding } = require('../services/webhookBranding');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    client.user.setPresence({
      activities: [{ name: 'Herox • /help', type: 0 }],
      status: 'dnd',
    });
    startCounterRefreshLoop(client);
    toroClans.rehydrateVoiceSessions(client)
      .catch((error) => console.error('[Clans] Could not restore voice sessions:', error));
    registerAzkar(client)
      .catch((error) => console.error('[Azkar] Could not start schedules:', error));
    syncWebhookBranding(client)
      .catch((error) => console.error('[Ready] Webhook branding sync failed:', error));
    console.log(`Logged in as ${client.user.tag}!`);
    console.log(`Prefix is: ${defaultPrefix()}`);

    try {
      const body = [...client.slashCommands.values()]
        .map((command) => typeof command.data?.toJSON === 'function' ? command.data.toJSON() : command.data)
        .filter((data) => data && typeof data.name === 'string' && typeof data.description === 'string');

      const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
      await rest.put(
        Routes.applicationCommands(client.user.id),
        { body }
      );
      console.log(`[Ready] ${body.length} slash command(s) registered.`);
    } catch (e) {
      console.error('[Ready] Failed to register slash commands:', error.message);
    }

    try {
      const { startDashboard } = await import('../dashboard/server.js');
      await startDashboard(client);
    } catch (error) {
      console.error('[Ready] Dashboard failed to start:', error);
    }
    await tenor.refresh();
    setTimeout(() => {
      syncEmojis(client).catch((error) => console.error('[Ready] Emoji sync failed:', error));
      syncBotAvatarLogo(client).catch((error) => console.error('[Ready] Bot avatar logo sync failed:', error));
    }, 10000);
  },
};
