'use strict';
const EMOJIS = require('../../lib/emojis.json');
const {
  PermissionFlagsBits, MessageFlags, ChannelType,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize,
  SectionBuilder, ThumbnailBuilder,
} = require('discord.js');
const { buildResponseContainer } = require('../../lib/v2');
const mediaGalleryStore = require('../../lib/mediaGalleryStore');
const extras = require('../../lib/extras');

module.exports = {
  name: 'setup_apply',
  description:
    'Setup the application panel. Usage: +setup_apply <#panel-channel> <#review-channel>',
  async execute(message, args) {
    if (!message.guild) return;

    const isAdmin =
      (process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID) ||
      message.member.permissions.has(PermissionFlagsBits.ManageGuild);
    if (!isAdmin) {
      const c = buildResponseContainer('missingPermission', {
        title: 'Application Setup Permission Required',
        body: 'You need **Manage Server** permission to configure applications.',
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const ids = (message.content.match(/\d{15,22}/g) || []);
    const panelCh = ids[0] && message.guild.channels.cache.get(ids[0]);
    const reviewCh = ids[1] && message.guild.channels.cache.get(ids[1]);

    if (!panelCh || panelCh.type !== ChannelType.GuildText ||
        !reviewCh || reviewCh.type !== ChannelType.GuildText) {
      const c = buildResponseContainer('failed', {
        title: 'Application Setup',
        body: 'Provide both channels.\n\n`+setup_apply #panel-channel #review-channel`\n\n• **panel-channel** — where the application panel is posted\n• **review-channel** — where applications arrive for staff review',
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    extras.setApplyConfig(message.guild.id, panelCh.id, reviewCh.id);

    const buttons = [
      new ButtonBuilder().setCustomId('apply:staff').setLabel('Staff Team').setStyle(ButtonStyle.Secondary).setEmoji(EMOJIS.team),
      new ButtonBuilder().setCustomId('apply:designer').setLabel('Designer').setStyle(ButtonStyle.Secondary).setEmoji(EMOJIS.vrs_purpleheart),
      new ButtonBuilder().setCustomId('apply:developer').setLabel('Developer').setStyle(ButtonStyle.Secondary).setEmoji(EMOJIS.dev),
      new ButtonBuilder().setCustomId('apply:event').setLabel('Event Hoster').setStyle(ButtonStyle.Secondary).setEmoji(EMOJIS.eventhoster),
      new ButtonBuilder().setCustomId('apply:partnership').setLabel('Partnership').setStyle(ButtonStyle.Secondary).setEmoji(EMOJIS.partner),
    ];

    const panelTitle = `${EMOJIS.custom_heart} __${message.guild.name}・Team Applications__`;

    const panel = new ContainerBuilder().setAccentColor(0xffbc65);
    panel.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${panelTitle}`));
    panel.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
    panel.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            '- __Want to become part of the Team and help make our community better? We\'re looking for dedicated, active, and responsible members to join us!__'
          )
        )
        .setThumbnailAccessory(
          new ThumbnailBuilder().setURL('https://static2.klipy.com/ii/4e7bea9f7a3371424e6c16ebc93252fe/f7/09/ASNKRAlwkgYgK2zlHs0P.gif')
        )
    );

    panel.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
    panel.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        '- ' + EMOJIS.team + ' **Staff Team** : Moderate and assist members\n' +
        '- ' + EMOJIS.vrs_purpleheart + ' **Designer** : Create visuals & graphics\n' +
        '- ' + EMOJIS.dev + ' **Developer** : Build bots & features\n' +
        '- ' + EMOJIS.eventhoster + ' **Event Hoster** : Organize fun community events\n' +
        '- ' + EMOJIS.partner + ' **Partnership** : Build server relationships'
      )
    );
    panel.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
    panel.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        EMOJIS.star + '・**Click a button below to submit your application. Take the matter seriously!**'
      )
    );
    panel.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
    panel.addMediaGalleryComponents(...mediaGalleryStore.mediaGalleryComponents('application.panel'));
    panel.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
    panel.addActionRowComponents(new ActionRowBuilder().addComponents(buttons.slice(0, 3)));
    panel.addActionRowComponents(new ActionRowBuilder().addComponents(buttons.slice(3, 5)));

    try {
      await panelCh.send({ components: [panel], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
      const ok = buildResponseContainer('success', {
        title: 'Application Panel Ready',
        body: `**Panel channel**: <#${panelCh.id}>\n**Review channel**: <#${reviewCh.id}>\n\nApplications will be delivered to the review channel and an admin can accept/decline/postpone there.`,
      });
      return message.reply({ components: [ok], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    } catch (e) {
      console.error('[setup_apply] error:', e);
      const c = buildResponseContainer('failed', {
        title: 'Application Setup Failed',
        body: `Could not post the panel.\n\nDetails: \`${e.message}\``,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
  },
};
