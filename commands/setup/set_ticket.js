'use strict';
const EMOJIS = require('../../lib/emojis.json');

const {
  PermissionFlagsBits,
  MessageFlags,
  ChannelType,
  ContainerBuilder,
  TextDisplayBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');

const { addCopyrightFooter, buildResponseContainer, decorate, WHITE } = require('../../lib/v2');
const mediaGalleryStore = require('../../lib/mediaGalleryStore');
const extras = require('../../lib/extras');

const PANEL_BODY =
  "- __Welcome to the Ticket Support. If you require assistance, have a question, or need to report an issue or someone, just open a ticket using the appropriate option below__:";

const CATEGORY_NAME = 'Herox・Tickets';

async function ensureCategory(guild, existingId) {
  if (existingId) {
    const cat = guild.channels.cache.get(existingId)
      || (await guild.channels.fetch(existingId).catch(() => null));
    if (cat && cat.type === ChannelType.GuildCategory) return cat;
  }

  const existing = guild.channels.cache.find(
    (ch) => ch.type === ChannelType.GuildCategory,
  );
  if (existing) return existing;

  return null;
}

function buildTicketPanel(guildName = 'Server') {
  const c = new ContainerBuilder().setAccentColor(WHITE);
  const title = `${EMOJIS.custom_heart} __${guildName}・Ticket Support__`;

  c.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(`## ${title}`),
  );
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
  );

  c.addSectionComponents(
    new SectionBuilder()
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(decorate(PANEL_BODY)),
      )
      .setThumbnailAccessory(
        new ThumbnailBuilder().setURL('https://static2.klipy.com/ii/4e7bea9f7a3371424e6c16ebc93252fe/f7/09/ASNKRAlwkgYgK2zlHs0P.gif'),
      ),
  );
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
  );

  c.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(
      '- ' + EMOJIS.vrs_annouce + ' **Pub** : Report spam or pub\n' +
      '- ' + EMOJIS.vrs_bughunter + ' **Bugs** : Report bugs or issues\n' +
      '- ' + EMOJIS.team + ' **Abuse** : Report abuse or harassment\n' +
      '- ' + EMOJIS.automod + ' **Server** : Server info or requests\n' +
      '- ' + EMOJIS.hammer + ' **Staff Abuse** : Report staff issues\n' +
      '- ' + EMOJIS.donate + ' **Donate** : Support The Server',
    ),
  );
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
  );

  c.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(EMOJIS.star + '・**Our team will review your request and assist you as soon as possible!**'),
  );
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
  );

  c.addMediaGalleryComponents(...mediaGalleryStore.mediaGalleryComponents('ticket.panel'));
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
  );

  const select = new StringSelectMenuBuilder()
    .setCustomId('ticket_panel_select')
    .setPlaceholder('Select ticket type')
    .addOptions(
      new StringSelectMenuOptionBuilder().setEmoji(EMOJIS.vrs_annouce).setLabel('Pub').setValue('pub').setDescription('Report spam or pub'),
      new StringSelectMenuOptionBuilder().setEmoji(EMOJIS.vrs_bughunter).setLabel('Bugs').setValue('bugs').setDescription('Report bugs or issues'),
      new StringSelectMenuOptionBuilder().setEmoji(EMOJIS.team).setLabel('Abuse').setValue('abuse').setDescription('Report abuse or harassment'),
      new StringSelectMenuOptionBuilder().setEmoji(EMOJIS.automod).setLabel('Server').setValue('server').setDescription('Server info or requests'),
      new StringSelectMenuOptionBuilder().setEmoji(EMOJIS.hammer).setLabel('Staff Abuse').setValue('staff_abuse').setDescription('Report staff issues'),
      new StringSelectMenuOptionBuilder().setEmoji(EMOJIS.donate).setLabel('Donate').setValue('donate').setDescription('Support the server'),
    );

  c.addActionRowComponents(new ActionRowBuilder().addComponents(select));
  return c;
}

module.exports = {
  name: 'set_ticket',
  description:
    'Auto-creates a Tickets category and posts the ticket panel in a chosen channel. Usage: +set_ticket [#panel-channel]',
  buildTicketPanel,
  async execute(message, args) {
    if (!message.guild) return;

    if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      const c = buildResponseContainer('missingPermission', {
        title: 'Ticket Setup Permission Required',
        body: 'You need **Manage Server** permission to configure tickets.',
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const me = message.guild.members.me;
    if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) {
      const c = buildResponseContainer('botCannot', {
        title: 'Herox Needs Manage Channels',
        body: 'Grant Herox **Manage Channels** permission so it can configure tickets.',
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const id = (message.content.match(/\d{15,22}/) || [])[0];
    let panelCh = (id && message.guild.channels.cache.get(id)) || message.channel;
    if (panelCh.type !== ChannelType.GuildText && panelCh.type !== ChannelType.GuildAnnouncement) {
      panelCh = message.channel;
    }

    const cfg = extras.getTicketCfg(message.guild.id);

    let category;
    try {
      category = await ensureCategory(message.guild, cfg.category);
    } catch (e) {
      const c = buildResponseContainer('failed', {
        title: 'Ticket Setup Failed',
        body: `Could not access the ticket category.\n\nDetails: \`${e.message}\``,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (!category) {
      const c = new ContainerBuilder()
        .setAccentColor(WHITE)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent('## set_ticket'))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(decorate(
          'Please create an existing category manually first, then run this command again.'
        )));
      addCopyrightFooter(c);
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    extras.setTicketCfg(message.guild.id, {
      category: category.id,
      panelChannel: panelCh.id,
    });

    const panel = buildTicketPanel(message.guild.name);
    try {
      await panelCh.send({
        components: [panel],
        flags: [MessageFlags.IsComponentsV2],
        allowedMentions: { parse: [] },
      });
    } catch (e) {
      const c = buildResponseContainer('failed', {
        title: 'Ticket Setup Failed',
        body: `Could not post the panel.\n\nDetails: \`${e.message}\``,
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const supportCount = (cfg.supportRoles || []).length;
    const ok = buildResponseContainer('success', {
      title: 'Ticket Panel Ready',
      body:
        `**Category:** <#${category.id}>\n` +
        `**Panel channel:** <#${panelCh.id}>\n` +
        `**Support roles configured:** \`${supportCount}\`\n\n` +
        (supportCount
          ? '_Support roles will be tagged when a ticket is opened._'
          : '_Add support roles with_ `+add_support @role` _so they get tagged on new tickets._'),
    });

    return message.reply({
      components: [ok],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
