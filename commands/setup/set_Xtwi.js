'use strict';

const {
  PermissionFlagsBits, MessageFlags, ChannelType,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const twitterStore = require('../../lib/twitterStore');

module.exports = {
  name: 'set_Xtwi',
  async execute(message) {
    if (!message.guild) return;

    const isAdmin =
      (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!isAdmin) {
      const c = buildContainer({ title: 'set_Xtwi', body: 'You need **Administrator** permission.', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const ids = (message.content.match(/\d{15,22}/g) || []);
    const panelCh = ids[0] && message.guild.channels.cache.get(ids[0]);
    const twitterCh = ids[1] && message.guild.channels.cache.get(ids[1]);

    if (!panelCh || panelCh.type !== ChannelType.GuildText ||
        !twitterCh || twitterCh.type !== ChannelType.GuildText) {
      const c = buildContainer({
        title: 'set_Xtwi',
        body: 'Provide both channels.\n\n`+set_Xtwi #panel-channel #twitter-channel`\n\n• **panel-channel** — where the Herox X panel is posted\n• **twitter-channel** — where tweets are sent',
        guildId: message.guild.id,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    twitterStore.setConfig(message.guild.id, panelCh.id, twitterCh.id);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('xtwi_setup_btn')
        .setLabel('Configure Herox X Panel')
        .setStyle(ButtonStyle.Secondary)
    );

    const c = buildContainer({
      title: 'Herox X Setup',
      body: `**Panel channel**: <#${panelCh.id}>\n**Tweet channel**: <#${twitterCh.id}>\n\nClick the button below to configure the panel design and choose between Buttons or a SelectMenu.`,
      guildId: message.guild.id,
    });
    c.addActionRowComponents(row);

    await message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
  },
};
