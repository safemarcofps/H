'use strict';
const EMOJIS = require('../../lib/emojis.json');

const {
  PermissionFlagsBits,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');

const db = require('../../lib/db');
const mediaGalleryStore = require('../../lib/mediaGalleryStore');
const ACCENT = 0xffbc65;

const MAP_ITEMS = [
  { id: 'rules', label: 'Server Rules', description: '__that\'s the Official channel where the rules are posted, you must check it.__' },
  { id: 'announcements', label: 'Announcements', description: '__Here where we post the latest news ( Events, Tournaments and more )__' },
  { id: 'roles', label: 'Self Roles', description: '__This is the Official channel to get your server profile roles.__' },
  { id: 'general', label: 'General Chat', description: '__Here is the main channel to chat and have fun with the server members.__' },
  { id: 'support', label: 'Support Tickets', description: '__Here you can open tickets to contact the server support about an issue or someone.__' },
  { id: 'voicehelp', label: 'Need Help', description: '__Here is the voice channel where you can contact the server support to report about something.__' },
  { id: 'applications', label: 'Applications', description: '__Here you can apply to join the community staff team.__' },
  { id: 'voicerooms', label: 'Voice Rooms', description: '__Here you can create your own private room that respect the server rules.__' },
  { id: 'giveaways', label: 'Giveaways', description: '__We post Giveaways & Gifts of the community in this channel.__' },
];

function getServerMap(gid) {
  const raw = db.getData();
  if (!raw.serverMap) raw.serverMap = {};
  if (!raw.serverMap[gid]) {
    raw.serverMap[gid] = { channels: {}, image: '' };
    MAP_ITEMS.forEach(item => raw.serverMap[gid].channels[item.id] = null);
  }
  return raw.serverMap[gid];
}

function buildMapDisplay(gid, map) {
  let display = '';
  MAP_ITEMS.forEach(item => {
    const channelId = map.channels[item.id];
    const channelInfo = channelId ? `<#${channelId}>` : EMOJIS.cross + ' Not set';
    display += `${EMOJIS.arrow}・${channelInfo}: ${item.description}\n\n`;
  });
  return display;
}

function buildMapSetupPanel(message, map, selectedItemId = MAP_ITEMS[0].id, showDeploy = false) {
  const selectedItem = MAP_ITEMS.find(item => item.id === selectedItemId) || MAP_ITEMS[0];
  const currentChannelId = map.channels[selectedItem.id];

  const container = new ContainerBuilder()
    .setAccentColor(ACCENT)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`# ${message.guild.name}・Server Map Setup`)
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent('Choose a map section, then select the channel for it.')
    )
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`map_item_select`)
          .setPlaceholder('Select map section')
          .addOptions(MAP_ITEMS.map(item =>
            new StringSelectMenuOptionBuilder()
              .setLabel(item.label)
              .setValue(item.id)
              .setDescription(item.description)
              .setDefault(item.id === selectedItem.id)
          ))
      )
    )
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId(`map_channel_select_${selectedItem.id}`)
          .setPlaceholder(currentChannelId ? `Current: <#${currentChannelId}>` : `Select channel for ${selectedItem.label}`)
          .setChannelTypes(ChannelType.GuildText, ChannelType.GuildVoice)
          .setMinValues(1)
          .setMaxValues(1)
      )
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(buildMapDisplay(message.guild.id, map))
    );

  if (showDeploy) {
    container.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('map_deploy')
          .setLabel(EMOJIS.rocket + ' Deploy Map')
          .setStyle(ButtonStyle.Secondary)
      )
    );
  }

  return container;
}

module.exports = {
  name: 'servermap',
  description: 'Setup server map with channel assignments',
  async execute(message, args) {
    const gid = message.guild.id;

    if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      const c = new ContainerBuilder()
        .setAccentColor(ACCENT)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent('You need **Manage Server** permission.'));
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const map = getServerMap(gid);
    const msg = await message.reply({
      components: [buildMapSetupPanel(message, map, MAP_ITEMS[0].id, false)],
      flags: [MessageFlags.IsComponentsV2],
    });

    const filter = (i) => i.user.id === message.author.id && (
      i.customId === 'map_item_select' ||
      i.customId.startsWith('map_channel_select_') ||
      i.customId === 'map_deploy'
    );

    const collector = msg.createMessageComponentCollector({ filter, time: 10 * 60 * 1000 });

    collector.on('collect', async (interaction) => {
      if (interaction.customId === 'map_item_select') {
        const selectedItemId = interaction.values[0];
        await interaction.update({
          components: [buildMapSetupPanel(message, map, selectedItemId, false)],
          flags: [MessageFlags.IsComponentsV2],
        });
        return;
      }

      if (interaction.customId === 'map_deploy') {
        const deployRow = new ActionRowBuilder().addComponents(
          new ChannelSelectMenuBuilder()
            .setCustomId('map_deploy_select')
            .setPlaceholder('Select channel to deploy the map...')
            .setChannelTypes(ChannelType.GuildText)
            .setMinValues(1)
            .setMaxValues(1)
        );

        const deployReply = await interaction.reply({
          content: 'Choose where to post the map:',
          components: [deployRow],
          ephemeral: true,
          fetchReply: true,
        });

        try {
          const deployFilter = (i) => i.user.id === message.author.id && i.customId === 'map_deploy_select';
          const deployInteraction = await deployReply.awaitMessageComponent({ filter: deployFilter, time: 5 * 60 * 1000 });

          await deployInteraction.deferReply({ ephemeral: true });

          const deployChannel = deployInteraction.channels.first();
          if (!deployChannel) {
            await deployInteraction.editReply({ content: 'No deploy channel selected.' });
            return;
          }

          const finalContainer = new ContainerBuilder()
            .setAccentColor(ACCENT)
            .addTextDisplayComponents(
              new TextDisplayBuilder().setContent(`# ${EMOJIS.custom_heart} __${message.guild.name}・Server Map__`)
            )
            .addSeparatorComponents(
              new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
            )
            .addMediaGalleryComponents(...mediaGalleryStore.mediaGalleryComponents('servermap.panel', map.image ? [map.image] : []))
            .addSeparatorComponents(
              new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
            )
            .addTextDisplayComponents(
              new TextDisplayBuilder().setContent(buildMapDisplay(gid, map))
            )
            .addSeparatorComponents(
              new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
            )
            .addTextDisplayComponents(
              new TextDisplayBuilder().setContent('-# ' + EMOJIS.vrs_rules + '・__The fastest way to get the basic informations about the server channels concept.__ ' + EMOJIS.custom_heart)
            );

          try {
            await deployChannel.send({
              components: [finalContainer],
              flags: [MessageFlags.IsComponentsV2],
              allowedMentions: { parse: [] },
            });

            await deployInteraction.editReply({
              content: `${EMOJIS.check} Server map deployed to <#${deployChannel.id}>`,
            });
          } catch (e) {
            await deployInteraction.editReply({
              content: `${EMOJIS.cross} Failed to deploy: ${e.message}`,
            });
          }
        } catch (e) {
          // Interaction timed out or was cancelled
        }

        return;
      }

      const selectedItemId = interaction.customId.replace('map_channel_select_', '');
      const selectedItem = MAP_ITEMS.find(item => item.id === selectedItemId);
      if (!selectedItem) return;

      const selectedChannel = interaction.channels.first();
      if (!selectedChannel) {
        await interaction.reply({ content: 'No channel was selected.', ephemeral: true });
        return;
      }

      map.channels[selectedItemId] = selectedChannel.id;
      db.save();

      const shouldDeploy = Object.values(map.channels).some(Boolean);
      await interaction.update({
        components: [buildMapSetupPanel(message, map, selectedItemId, shouldDeploy)],
        flags: [MessageFlags.IsComponentsV2],
      });
    });
  },
};

