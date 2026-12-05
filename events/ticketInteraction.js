'use strict';

const {
  Events,
  MessageFlags,
  PermissionFlagsBits,
  ChannelType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
} = require('discord.js');

const { addCopyrightFooter, decorate, WHITE } = require('../lib/v2');
const extras = require('../lib/extras');
const modLogger = require('../lib/modLogger');

function buildSimpleContainer({ title, body }) {
  const c = new ContainerBuilder().setAccentColor(WHITE);
  c.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${title}`));
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
  );
  c.addTextDisplayComponents(new TextDisplayBuilder().setContent(decorate(body)));
  addCopyrightFooter(c);
  return c;
}

async function replyContainer(interaction, { title, body, ephemeral = true, allowedMentions }) {
  const c = buildSimpleContainer({ title, body });
  const payload = {
    components: [c],
    flags: ephemeral
      ? [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral]
      : [MessageFlags.IsComponentsV2],
    allowedMentions: allowedMentions || { parse: [] },
  };
  if (interaction.deferred || interaction.replied) {
    return interaction.editReply(payload).catch(() => {});
  }
  return interaction.reply(payload).catch(() => {});
}

function buildOpenedContainer({ supportRoleIds, reason, openerId, ticketNumber }) {
  const c = new ContainerBuilder().setAccentColor(WHITE);
  c.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(`## Ticket #${ticketNumber || '?'} — opened`),
  );
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
  );
  const supportTag = supportRoleIds.length
    ? supportRoleIds.map(r => `<@&${r}>`).join(' ')
    : '_no support role configured — use_ `+add_support @role`';
  const openerTag = openerId ? `<@${openerId}>` : '';
  c.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(decorate(
      `${openerTag ? openerTag + ' ' : ''}${supportTag}\n\n` +
      `Our staff support gonna be in any minute here to serve you.\n\n` +
      `**Opened by:**\n${openerTag || '_unknown_'}\n\n` +
      `**Reason:**\n${reason || '_none provided_'}`,
    )),
  );
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
  );

  const select = new StringSelectMenuBuilder()
    .setCustomId('ticket_manage_select')
    .setPlaceholder('Ticket actions ...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Close ticket')
        .setValue('close')
        .setDescription('Close and delete this ticket'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Edit reason')
        .setValue('edit_reason')
        .setDescription('Update the reason of this ticket'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Ping staff again')
        .setValue('ping_staff')
        .setDescription('Notify support again so they come faster'),
    );

  c.addActionRowComponents(new ActionRowBuilder().addComponents(select));
  addCopyrightFooter(c);
  return c;
}

function sanitizeName(name) {
  return String(name || 'ticket')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'ticket';
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    try {

      if (interaction.isStringSelectMenu() && interaction.customId === 'ticket_panel_select') {
        const choice = interaction.values[0];

        if (choice === 'pub' || choice === 'bugs' || choice === 'abuse' || choice === 'server' || choice === 'staff_abuse' || choice === 'donate') {
          const labels = {
            pub: 'Pub',
            bugs: 'Bugs',
            abuse: 'Abuse',
            server: 'Server',
            staff_abuse: 'Staff Abuse',
            donate: 'Donate',
          };
          const modal = new ModalBuilder()
            .setCustomId(`ticket_create_modal:${choice}`)
            .setTitle(`Open ${labels[choice]} ticket`)
            .addComponents(
              new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                  .setCustomId('name')
                  .setLabel('Ticket name')
                  .setStyle(TextInputStyle.Short)
                  .setRequired(true)
                  .setMaxLength(60)
                  .setPlaceholder('e.g. account-issue, report-user, bug'),
              ),
              new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                  .setCustomId('reason')
                  .setLabel('What do you need help with / report?')
                  .setStyle(TextInputStyle.Paragraph)
                  .setRequired(true)
                  .setMaxLength(1000)
                  .setPlaceholder('Describe what you need help with or what you want to report'),
              ),
            );
          await interaction.showModal(modal);
          return;
        }

        if (choice === 'instant_close') {
          const myTickets = extras.findUserTickets(interaction.guild.id, interaction.user.id);
          const live = myTickets.filter(t => interaction.guild.channels.cache.get(t.channelId));
          if (!live.length) {
            await replyContainer(interaction, {
              title: 'No open ticket',
              body: 'You have no open ticket to close right now.',
            });
            return;
          }
          live.sort((a, b) => (b.openedAt || 0) - (a.openedAt || 0));
          const target = live[0];

          const modal = new ModalBuilder()
            .setCustomId(`ticket_instant_close_modal:${target.channelId}`)
            .setTitle('Instant close ticket')
            .addComponents(
              new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                  .setCustomId('close_reason')
                  .setLabel('Why do you want to close it instantly?')
                  .setStyle(TextInputStyle.Paragraph)
                  .setRequired(true)
                  .setMaxLength(1000)
                  .setPlaceholder('Explain briefly why you want to close this ticket right now'),
              ),
            );
          await interaction.showModal(modal);
          return;
        }

        return;
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('ticket_create_modal')) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const guild = interaction.guild;
        const cfg = extras.getTicketCfg(guild.id);
        if (!cfg || !cfg.category) {
          await replyContainer(interaction, {
            title: 'Ticket system not configured',
            body: 'The ticket system is not configured yet. Ask an admin to run `+set_ticket` first.',
          });
          return;
        }

        const type = interaction.customId.split(':')[1] || 'general';
        const name = interaction.fields.getTextInputValue('name');
        const reason = interaction.fields.getTextInputValue('reason');
        const safeName = sanitizeName(name || type);
        const num = extras.nextTicketNumber(guild.id);

        const overwrites = [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          {
            id: interaction.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.AttachFiles,
              PermissionFlagsBits.EmbedLinks,
            ],
          },
          {
            id: guild.members.me.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.ManageChannels,
              PermissionFlagsBits.ManageMessages,
              PermissionFlagsBits.EmbedLinks,
              PermissionFlagsBits.AttachFiles,
            ],
          },
        ];
        for (const roleId of (cfg.supportRoles || [])) {
          if (!guild.roles.cache.get(roleId)) continue;
          overwrites.push({
            id: roleId,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.AttachFiles,
              PermissionFlagsBits.EmbedLinks,
              PermissionFlagsBits.ManageMessages,
            ],
          });
        }

        let channel;
        try {
          channel = await guild.channels.create({
            name: `ticket-${num}-${safeName}`.slice(0, 90),
            type: ChannelType.GuildText,
            parent: cfg.category,
            permissionOverwrites: overwrites,
            topic: `Ticket #${num} opened by ${interaction.user.tag}・Reason: ${reason}`,
            reason: `Ticket opened by ${interaction.user.tag}`,
          });
        } catch (e) {
          await replyContainer(interaction, {
            title: 'Could not create ticket',
            body: `Could not create the ticket channel.\n\nError: \`${e.message}\``,
          });
          return;
        }

        extras.setTicket(guild.id, channel.id, {
          userId: interaction.user.id,
          reason,
          name,
          number: num,
          openedAt: Date.now(),
        });

        const supportRoleIds = cfg.supportRoles || [];
        const opened = buildOpenedContainer({
          supportRoleIds,
          reason,
          openerId: interaction.user.id,
          ticketNumber: num,
        });

        let sentMessage = null;
        try {
          sentMessage = await channel.send({
            components: [opened],
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: {
              users: [interaction.user.id],
              roles: supportRoleIds.slice(),
            },
          });
        } catch (err) {
          console.error('[ticketInteraction] failed to send opened container:', err);
        }

        if (sentMessage) {
          extras.updateTicket(guild.id, channel.id, { panelMessageId: sentMessage.id });
        }

        await replyContainer(interaction, {
          title: 'Ticket ready',
          body:
            `Your ticket is ready: <#${channel.id}>\n\n` +
            `**Ticket number:** \`#${num}\`\n` +
            `**Reason:**\n${reason}`,
        });

        modLogger.log(guild, 'ticket', {
          target: interaction.user,
          moderator: interaction.user,
          reason,
          extra: {
            Event: 'Opened',
            Ticket: `#${num} (<#${channel.id}>)`,
            Channel: `<#${channel.id}>`,
          },
        }).catch(() => {});
        return;
      }

      if (interaction.isStringSelectMenu() && interaction.customId === 'ticket_manage_select') {
        const ticket = extras.getTicket(interaction.guild.id, interaction.channel.id);
        if (!ticket) {
          await replyContainer(interaction, {
            title: 'Not a ticket',
            body: 'This channel is not a tracked ticket channel.',
          });
          return;
        }

        const cfg = extras.getTicketCfg(interaction.guild.id);
        const supportRoleIds = cfg.supportRoles || [];
        const isOpener = interaction.user.id === ticket.userId;
        const isSupport = interaction.member.roles.cache.some(r => supportRoleIds.includes(r.id))
          || interaction.member.permissions.has(PermissionFlagsBits.ManageChannels);

        const action = interaction.values[0];

        if (action === 'close') {
          if (!isOpener && !isSupport) {
            await replyContainer(interaction, {
              title: 'Permission denied',
              body: 'Only the ticket opener or a support member can close this ticket.',
            });
            return;
          }
          const c = buildSimpleContainer({
            title: `Ticket #${ticket.number || '?'} — closing`,
            body:
              `Closed by <@${interaction.user.id}>.\n\n` +
              `**Opened by:** <@${ticket.userId}>\n` +
              `**Reason:**\n${ticket.reason || '_none_'}\n\n` +
              `This channel will be deleted in **5s**.`,
          });
          await interaction.reply({
            components: [c],
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: { parse: [] },
          });

          modLogger.log(interaction.guild, 'ticket', {
            target: { id: ticket.userId },
            moderator: interaction.user,
            reason: ticket.reason || '_none_',
            extra: {
              Event: 'Closed',
              Ticket: `#${ticket.number || '?'} (${interaction.channel.name})`,
              ClosedBy: `<@${interaction.user.id}>`,
            },
          }).catch(() => {});

          extras.deleteTicket(interaction.guild.id, interaction.channel.id);
          setTimeout(() => {
            interaction.channel.delete(`Ticket closed by ${interaction.user.tag}`).catch(() => {});
          }, 5000);
          return;
        }

        if (action === 'edit_reason') {
          if (!isOpener && !isSupport) {
            await replyContainer(interaction, {
              title: 'Permission denied',
              body: 'Only the ticket opener or a support member can edit the reason.',
            });
            return;
          }
          const modal = new ModalBuilder()
            .setCustomId('ticket_edit_reason_modal')
            .setTitle('Edit ticket reason')
            .addComponents(
              new ActionRowBuilder().addComponents(
                new TextInputBuilder()
                  .setCustomId('reason')
                  .setLabel('New reason')
                  .setStyle(TextInputStyle.Paragraph)
                  .setRequired(true)
                  .setMaxLength(1000)
                  .setValue(String(ticket.reason || '').slice(0, 1000)),
              ),
            );
          await interaction.showModal(modal);
          return;
        }

        if (action === 'ping_staff') {
          if (!supportRoleIds.length) {
            await replyContainer(interaction, {
              title: 'No support role',
              body: 'No support role is configured. Ask an admin to run `+add_support @role`.',
            });
            return;
          }
          const c = buildSimpleContainer({
            title: 'Support pinged',
            body:
              `${supportRoleIds.map(r => `<@&${r}>`).join(' ')} — support is needed here.\n\n` +
              `**Requested by:** <@${interaction.user.id}>\n` +
              `**Ticket:** #${ticket.number || '?'}`,
          });
          await interaction.reply({
            components: [c],
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: { roles: supportRoleIds.slice() },
          });
          return;
        }
      }

      if (interaction.isModalSubmit() && interaction.customId === 'ticket_edit_reason_modal') {
        const ticket = extras.getTicket(interaction.guild.id, interaction.channel.id);
        if (!ticket) {
          await replyContainer(interaction, {
            title: 'Not a ticket',
            body: 'This channel is not a tracked ticket channel.',
          });
          return;
        }
        const newReason = interaction.fields.getTextInputValue('reason');
        const oldReason = ticket.reason || '';
        extras.updateTicket(interaction.guild.id, interaction.channel.id, { reason: newReason });

        interaction.channel.setTopic(
          `Ticket #${ticket.number || '?'} opened by <@${ticket.userId}>・Reason: ${newReason}`.slice(0, 1024),
        ).catch(() => {});

        const cfg = extras.getTicketCfg(interaction.guild.id);
        const supportRoleIds = cfg.supportRoles || [];
        const updatedContainer = buildOpenedContainer({
          supportRoleIds,
          reason: newReason,
          openerId: ticket.userId,
          ticketNumber: ticket.number,
        });

        let edited = false;
        if (ticket.panelMessageId) {
          try {
            const msg = await interaction.channel.messages.fetch(ticket.panelMessageId);
            await msg.edit({
              components: [updatedContainer],
              flags: [MessageFlags.IsComponentsV2],
              allowedMentions: { parse: [] },
            });
            edited = true;
          } catch (err) {
            console.error('[ticketInteraction] could not edit opened container:', err?.message || err);
          }
        }

        if (edited) {
          await replyContainer(interaction, {
            title: 'Reason updated',
            body:
              `The ticket panel has been updated in place.\n\n` +
              `**Updated by:** <@${interaction.user.id}>\n` +
              `**Old reason:**\n${oldReason || '_none_'}\n\n` +
              `**New reason:**\n${newReason}`,
          });
        } else {

          const c = buildSimpleContainer({
            title: `Ticket #${ticket.number || '?'} — reason updated`,
            body:
              `**Updated by:** <@${interaction.user.id}>\n` +
              `**Old reason:**\n${oldReason || '_none_'}\n\n` +
              `**New reason:**\n${newReason}`,
          });
          await interaction.reply({
            components: [c],
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: { parse: [] },
          });
        }

        modLogger.log(interaction.guild, 'ticket', {
          target: { id: ticket.userId },
          moderator: interaction.user,
          reason: newReason,
          extra: {
            Event: 'Reason edited',
            Ticket: `#${ticket.number || '?'} (<#${interaction.channel.id}>)`,
            'Old reason': oldReason || '_none_',
            'New reason': newReason,
          },
        }).catch(() => {});
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('ticket_instant_close_modal:')) {
        const channelId = interaction.customId.split(':')[1];
        const ticket = extras.getTicket(interaction.guild.id, channelId);
        if (!ticket) {
          await replyContainer(interaction, {
            title: 'Ticket gone',
            body: 'That ticket no longer exists.',
          });
          return;
        }
        if (ticket.userId !== interaction.user.id) {
          await replyContainer(interaction, {
            title: 'Permission denied',
            body: 'Only the ticket opener can instant-close their own ticket.',
          });
          return;
        }

        const closeReason = interaction.fields.getTextInputValue('close_reason');
        const channel = interaction.guild.channels.cache.get(channelId)
          || await interaction.guild.channels.fetch(channelId).catch(() => null);

        await replyContainer(interaction, {
          title: 'Closing ticket',
          body:
            `Closing your ticket <#${channelId}> in **5s**.\n\n` +
            `**Ticket:** #${ticket.number || '?'}\n` +
            `**Close reason:**\n${closeReason}`,
        });

        if (channel) {
          const c = buildSimpleContainer({
            title: `Ticket #${ticket.number || '?'} — instant-closed`,
            body:
              `Closed by <@${interaction.user.id}>.\n\n` +
              `**Original reason:**\n${ticket.reason || '_none_'}\n\n` +
              `**Close reason:**\n${closeReason}\n\n` +
              `This channel will be deleted in **5s**.`,
          });
          await channel.send({
            components: [c],
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: { parse: [] },
          }).catch(() => {});
        }

        modLogger.log(interaction.guild, 'ticket', {
          target: { id: ticket.userId },
          moderator: interaction.user,
          reason: closeReason,
          extra: {
            Event: 'Instant-closed',
            Ticket: `#${ticket.number || '?'} (${channel ? channel.name : channelId})`,
            'Original reason': ticket.reason || '_none_',
          },
        }).catch(() => {});

        extras.deleteTicket(interaction.guild.id, channelId);
        setTimeout(() => {
          if (channel) channel.delete(`Instant-closed by ${interaction.user.tag}: ${closeReason}`).catch(() => {});
        }, 5000);
        return;
      }
    } catch (e) {
      console.error('[ticketInteraction error]', e);
      try {
        if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
          await replyContainer(interaction, {
            title: 'Something went wrong',
            body: `An error occurred while handling this ticket action.\n\n\`${e.message || e}\``,
          });
        }
      } catch {  }
    }
  },
};
