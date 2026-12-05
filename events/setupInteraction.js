'use strict';

const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');
const { buildResponseContainer } = require('../lib/v2');
const access = require('../lib/accessStore');
const verifyStore = require('../lib/verifyStore');
const jailStore = require('../lib/jailStore');
const jailerStore = require('../lib/jailerStore');
const autoroleStore = require('../lib/autoroleStore');
const modLogStore = require('../lib/modLogStore');
const extras = require('../lib/extras');

function isAdmin(interaction) {
  return (
    (process.env.ADMIN_ID && interaction.user.id === process.env.ADMIN_ID) ||
    access.isOwner(interaction.user.id) ||
    interaction.member?.permissions.has(PermissionFlagsBits.Administrator)
  );
}

function textInput(customId, label, placeholder, style = TextInputStyle.Short) {
  return new ActionRowBuilder().addComponents(
    new TextInputBuilder()
      .setCustomId(customId)
      .setLabel(label)
      .setPlaceholder(placeholder)
      .setStyle(style)
      .setRequired(true)
  );
}

function showModal(interaction, customId, title, inputs) {
  const modal = new ModalBuilder().setCustomId(customId).setTitle(title);
  modal.addComponents(...inputs);
  return interaction.showModal(modal);
}

function roleFromInput(guild, raw) {
  const id = String(raw || '').match(/\d{15,22}/)?.[0];
  return id ? guild.roles.cache.get(id) : null;
}

function parseRoles(guild, raw) {
  return String(raw || '').split(',').map((value) => roleFromInput(guild, value)).filter(Boolean);
}

function channelFromInput(guild, raw) {
  const id = String(raw || '').match(/\d{15,22}/)?.[0];
  return id ? guild.channels.cache.get(id) : null;
}

function reply(interaction, title, body, type = 'success') {
  const c = buildResponseContainer(type, { title, body });
  return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral] });
}

function commandMessage(interaction, content) {
  return {
    guild: interaction.guild,
    member: interaction.member,
    author: interaction.user,
    channel: interaction.channel,
    content,
    mentions: { roles: { first: () => null } },
    reply: (payload) => interaction.reply(payload),
  };
}

module.exports = {
  name: 'interactionCreate',
  async execute(interaction) {
    if (!interaction.isButton() && !interaction.isModalSubmit()) return;
    if (!interaction.customId.startsWith('setup_')) return;

    if (!interaction.guild) return;
    if (!isAdmin(interaction)) {
      const c = buildResponseContainer('missingPermission', {
        title: 'Setup Permission Required',
        body: 'You need **Administrator** permission to use this panel.',
      });
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral] });
    }

    if (interaction.customId === 'setup_logs') {
      const { buildPanel } = require('../commands/setup/set_logs');
      return interaction.reply({
        components: [buildPanel(interaction.guild.id, interaction.user.id)],
        flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral],
      });
    }

    if (interaction.isButton()) {
      const modals = {
        setup_verification: () => showModal(interaction, 'setup_verification_modal', 'Verification Setup', [
          textInput('verified_role', 'Verified Role ID', '123456789012345678'),
          textInput('verified_female_role', 'Verified Female Role ID', '123456789012345678'),
          textInput('verificator_role', 'Verificator Role ID', '123456789012345678'),
          textInput('verify_logs_channel', 'Verify Logs Channel ID', '123456789012345678'),
        ]),
        setup_jail: () => showModal(interaction, 'setup_jail_modal', 'Jail Setup', [
          textInput('jail_role', 'Jail Role ID', '123456789012345678'),
          textInput('jailer_role', 'Jailer Role ID', '123456789012345678'),
          textInput('jail_logs_channel', 'Jail Logs Channel ID', '123456789012345678'),
        ]),
        setup_autorole: () => showModal(interaction, 'setup_autorole_modal', 'Autorole Setup', [
          textInput('autorole_ids', 'Autorole IDs', '123456789012345678, 987654321098765432', TextInputStyle.Paragraph),
        ]),
        setup_ticket: () => showModal(interaction, 'setup_ticket_modal', 'Ticket Setup', [
          textInput('ticket_panel_channel', 'Panel Channel ID', '123456789012345678'),
        ]),
        setup_apply: () => showModal(interaction, 'setup_apply_modal', 'Application Setup', [
          textInput('apply_panel_channel', 'Panel Channel ID', '123456789012345678'),
          textInput('apply_review_channel', 'Review Channel ID', '987654321098765432'),
        ]),
      };
      return modals[interaction.customId]?.();
    }

    const fields = interaction.fields;
    if (interaction.customId === 'setup_verification_modal') {
      const verified = roleFromInput(interaction.guild, fields.getTextInputValue('verified_role'));
      const female = roleFromInput(interaction.guild, fields.getTextInputValue('verified_female_role'));
      const verificator = roleFromInput(interaction.guild, fields.getTextInputValue('verificator_role'));
      const verifyLogs = channelFromInput(interaction.guild, fields.getTextInputValue('verify_logs_channel'));
      if (!verified || !female || !verificator || !verifyLogs) {
        return reply(interaction, 'Verification Setup', 'A role or verify logs channel ID was not found.', 'failed');
      }
      if (verifyLogs.type !== ChannelType.GuildText) return reply(interaction, 'Verification Setup', 'Verify logs must be a text channel.', 'failed');
      verifyStore.setVerifiedRole(interaction.guild.id, verified.id);
      verifyStore.setVerifiedFemaleRole(interaction.guild.id, female.id);
      extras.addVerificatorRole(interaction.guild.id, verificator.id);
      modLogStore.setChannel(interaction.guild.id, 'verify', verifyLogs.id);
      return reply(interaction, 'Verification Configured',
        `Verified: <@&${verified.id}>\nVerified Female: <@&${female.id}>\n` +
        `Verificator: <@&${verificator.id}>\nVerify logs: <#${verifyLogs.id}>`, 'success');
    }

    if (interaction.customId === 'setup_jail_modal') {
      const role = roleFromInput(interaction.guild, fields.getTextInputValue('jail_role'));
      const jailer = roleFromInput(interaction.guild, fields.getTextInputValue('jailer_role'));
      const jailLogs = channelFromInput(interaction.guild, fields.getTextInputValue('jail_logs_channel'));
      if (!role || !jailer || !jailLogs) return reply(interaction, 'Jail Setup', 'A role or jail logs channel ID was not found.', 'failed');
      if (jailLogs.type !== ChannelType.GuildText) return reply(interaction, 'Jail Setup', 'Jail logs must be a text channel.', 'failed');
      jailStore.setRole(interaction.guild.id, role.id);
      jailerStore.addJailerRole(interaction.guild.id, jailer.id);
      jailStore.setLogChannel(interaction.guild.id, jailLogs.id);
      return reply(interaction, 'Jail Configured',
        `Jail role: <@&${role.id}>\nJailer role: <@&${jailer.id}>\nJail logs: <#${jailLogs.id}>`, 'success');
    }

    if (interaction.customId === 'setup_autorole_modal') {
      const roles = parseRoles(interaction.guild, fields.getTextInputValue('autorole_ids'));
      if (!roles.length) return reply(interaction, 'Autorole Setup', 'No valid role IDs were found.', 'failed');
      for (const role of roles) autoroleStore.addForGuild(interaction.guild.id, role.id);
      return reply(interaction, 'Autoroles Configured', roles.map((role) => `<@&${role.id}>`).join(', '), 'success');
    }

    if (interaction.customId === 'setup_ticket_modal') {
      const channelId = fields.getTextInputValue('ticket_panel_channel').match(/\d{15,22}/)?.[0];
      const channel = channelId && interaction.guild.channels.cache.get(channelId);
      if (!channel) return reply(interaction, 'Ticket Setup', 'The panel channel ID was not found.', 'failed');
      return require('../commands/setup/set_ticket').execute(
        commandMessage(interaction, `+set_ticket ${channel.id}`), [channel.id]
      );
    }

    if (interaction.customId === 'setup_apply_modal') {
      const panelId = fields.getTextInputValue('apply_panel_channel').match(/\d{15,22}/)?.[0];
      const reviewId = fields.getTextInputValue('apply_review_channel').match(/\d{15,22}/)?.[0];
      const panel = panelId && interaction.guild.channels.cache.get(panelId);
      const review = reviewId && interaction.guild.channels.cache.get(reviewId);
      if (!panel || !review) return reply(interaction, 'Application Setup', 'One or both channel IDs were not found.', 'failed');
      return require('../commands/setup/setup_apply').execute(
        commandMessage(interaction, `+setup_apply ${panel.id} ${review.id}`), [panel.id, review.id]
      );
    }
  },
};
