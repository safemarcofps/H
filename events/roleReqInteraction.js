'use strict';
const EMOJIS = require('../lib/emojis.json');

const {
  ModalBuilder, TextInputBuilder, TextInputStyle,
  ActionRowBuilder, MessageFlags, ChannelType,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
  ButtonBuilder, ButtonStyle,
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize,
  SectionBuilder, ThumbnailBuilder,
} = require('discord.js');
const { buildContainer, buildCustomContainer, addCopyrightFooter } = require('../lib/v2');
const roleReqStore = require('../lib/roleReqStore');
const verifyStore = require('../lib/verifyStore');
const mediaGalleryStore = require('../lib/mediaGalleryStore');

const wizard = new Map();
function wkey(g, u) { return `${g}:${u}`; }

module.exports = [
  {
    name: 'interactionCreate',
    async execute(interaction, client) {
      if (interaction.isButton() && interaction.customId === 'rolereq_setup_btn') {
        const modal = new ModalBuilder()
          .setCustomId('rolereq_container_modal')
          .setTitle('Role Request Setup');
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('rr_panel_channel')
              .setLabel('Panel Channel ID')
              .setStyle(TextInputStyle.Short)
              .setPlaceholder('123456789012345678')
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('rr_request_channel')
              .setLabel('Request Review Channel ID')
              .setStyle(TextInputStyle.Short)
              .setPlaceholder('987654321098765432')
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('rr_special_roles')
              .setLabel('Special Roles')
              .setStyle(TextInputStyle.Paragraph)
              .setPlaceholder('123456789012345678, 987654321098765432')
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('rr_power_roles')
              .setLabel('Power Roles')
              .setStyle(TextInputStyle.Paragraph)
              .setPlaceholder('Role IDs separated by commas')
              .setRequired(false)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('rr_game_roles')
              .setLabel('Special Games Roles')
              .setStyle(TextInputStyle.Paragraph)
              .setPlaceholder('Role IDs separated by commas')
              .setRequired(false)
          ),
        );
        await interaction.showModal(modal);
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId === 'rolereq_container_modal') {
        const panelChId = interaction.fields.getTextInputValue('rr_panel_channel').trim();
        const requestChId = interaction.fields.getTextInputValue('rr_request_channel').trim();
        const categoryInputs = {
          'Special Roles': interaction.fields.getTextInputValue('rr_special_roles'),
          'Power Roles': interaction.fields.getTextInputValue('rr_power_roles'),
          'Special Games Roles': interaction.fields.getTextInputValue('rr_game_roles'),
          'Remove Roles': '',
        };

        const panelCh = interaction.guild.channels.cache.get(panelChId);
        const requestCh = interaction.guild.channels.cache.get(requestChId);
        if (!panelCh || panelCh.type !== ChannelType.GuildText ||
            !requestCh || requestCh.type !== ChannelType.GuildText) {
          const c = buildContainer({ title: 'Error', body: 'Invalid channel IDs.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }

        const categories = {};
        const validRoles = [];
        for (const [category, rawIds] of Object.entries(categoryInputs)) {
          categories[category] = [];
          for (const roleId of rawIds.split(',').map(id => id.trim()).filter(id => /^\d{15,22}$/.test(id))) {
            const role = interaction.guild.roles.cache.get(roleId);
            if (role) {
              const roleData = { id: roleId, name: role.name };
              validRoles.push(roleData);
              categories[category].push(roleData);
            }
          }
        }
        if (!validRoles.length) {
          const c = buildContainer({ title: 'Error', body: 'No valid roles found.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }

        wizard.set(wkey(interaction.guild.id, interaction.user.id), {
          panelChId, requestChId, validRoles, categories, componentType: 'selectmenu',
        });
        return postRoleReqPanel(interaction, wizard.get(wkey(interaction.guild.id, interaction.user.id)));
      }

      if (interaction.isButton() && (interaction.customId === 'rolereq_use_buttons' || interaction.customId === 'rolereq_use_selectmenu')) {
        const state = wizard.get(wkey(interaction.guild.id, interaction.user.id));
        if (!state) {
          const c = buildContainer({ title: 'Error', body: 'Session expired. Run +set_rolereq again.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        state.componentType = interaction.customId === 'rolereq_use_buttons' ? 'buttons' : 'selectmenu';
        wizard.set(wkey(interaction.guild.id, interaction.user.id), state);
        return postRoleReqPanel(interaction, state);
      }

      if (interaction.isButton() && interaction.customId.startsWith('rolereq_btn_')) {
        const roleId = interaction.customId.replace('rolereq_btn_', '');
        const role = interaction.guild.roles.cache.get(roleId);
        if (!role) return;
        const modal = new ModalBuilder()
          .setCustomId(`rolereq_modal_${roleId}`)
          .setTitle(`Request ${role.name}`.slice(0, 45));
        modal.addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('request_reason')
            .setLabel('Why do you want this role?')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(1000)
        ));
        await interaction.showModal(modal);
        return;
      }

      if (interaction.isStringSelectMenu() && interaction.customId === 'rolereq_select') {
        const category = interaction.values[0];
        const config = roleReqStore.getConfig(interaction.guild.id);

        if (category === 'Remove Role') {
          const verifyConfig = verifyStore.getConfig(interaction.guild.id);
          const protectedRoleIds = new Set([
            verifyConfig.verifiedRole,
            verifyConfig.verifiedFemaleRole,
          ].filter(Boolean));
          const removableRoles = interaction.member.roles.cache
            .filter(role => role.id !== interaction.guild.id && !protectedRoleIds.has(role.id))
            .first(25);
          if (!removableRoles.length) {
            const c = buildContainer({
              title: 'Remove Roles',
              body: 'You do not have any removable roles. Verified roles cannot be removed here.',
              guildId: interaction.guild.id,
            });
            return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
          }
          const removeSelect = new StringSelectMenuBuilder()
            .setCustomId('rolereq_remove_select')
            .setPlaceholder('Select a role to remove...');
          for (const role of removableRoles) {
            removeSelect.addOptions(new StringSelectMenuOptionBuilder()
              .setLabel(role.name).setValue(role.id).setDescription(`Remove ${role.name}`));
          }
          const c = buildContainer({
            title: 'Remove Roles',
            body: 'Select one of your roles to remove. Verified roles are protected.',
            guildId: interaction.guild.id,
          });
          c.addActionRowComponents(new ActionRowBuilder().addComponents(removeSelect));
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }

        const roles = config?.categories?.[category] || [];
        if (!roles.length) {
          const c = buildContainer({
            title: `${category} Roles`,
            body: 'No roles have been configured in this category yet.',
            guildId: interaction.guild.id,
          });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        const roleSelect = new StringSelectMenuBuilder()
          .setCustomId('rolereq_role_select')
          .setPlaceholder('Select a role to request...');
        for (const configuredRole of roles.slice(0, 25)) {
          roleSelect.addOptions(new StringSelectMenuOptionBuilder()
            .setLabel(configuredRole.name)
            .setValue(configuredRole.id)
            .setDescription(`Request ${configuredRole.name} role`));
        }
        const c = buildContainer({
          title: `${category} Roles`,
          body: 'Choose a role to continue your request.',
          guildId: interaction.guild.id,
        });
        c.addActionRowComponents(new ActionRowBuilder().addComponents(roleSelect));
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }

      if (interaction.isStringSelectMenu() && interaction.customId === 'rolereq_remove_select') {
        const roleId = interaction.values[0];
        const verifyConfig = verifyStore.getConfig(interaction.guild.id);
        const protectedRoleIds = new Set([
          verifyConfig.verifiedRole,
          verifyConfig.verifiedFemaleRole,
        ].filter(Boolean));
        const role = interaction.guild.roles.cache.get(roleId);
        if (!role || protectedRoleIds.has(roleId)) {
          const c = buildContainer({
            title: 'Role Protected',
            body: 'You cannot remove the Verified or Verified Female role.',
            guildId: interaction.guild.id,
          });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        if (!interaction.member.roles.cache.has(roleId)) {
          const c = buildContainer({ title: 'Role Not Found', body: 'You no longer have that role.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        try {
          await interaction.member.roles.remove(role, 'Role removed through the role request panel');
          const c = buildContainer({ title: 'Role Removed', body: `Removed **${role.name}** from your roles.`, guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        } catch (error) {
          const c = buildContainer({ title: 'Unable To Remove Role', body: `I could not remove **${role.name}**. The role may be above my highest role.`, guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
      }

      if (interaction.isStringSelectMenu() && interaction.customId === 'rolereq_role_select') {
        const roleId = interaction.values[0];
        const role = interaction.guild.roles.cache.get(roleId);
        if (!role) {
          const c = buildContainer({ title: 'Error', body: 'Role not found.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        const modal = new ModalBuilder()
          .setCustomId(`rolereq_modal_${roleId}`)
          .setTitle(`Request ${role.name}`.slice(0, 45));
        modal.addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('request_reason')
            .setLabel('Why do you want this role?')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(1000)
        ));
        await interaction.showModal(modal);
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('rolereq_modal_')) {
        const roleId = interaction.customId.replace('rolereq_modal_', '');
        const reason = interaction.fields.getTextInputValue('request_reason');
        const config = roleReqStore.getConfig(interaction.guild.id);
        if (!config || !config.requestChannelId) {
          const c = buildContainer({ title: 'Error', body: 'Role request system is not configured.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        const requestChannel = interaction.guild.channels.cache.get(config.requestChannelId);
        const role = interaction.guild.roles.cache.get(roleId);
        if (!requestChannel || !role) {
          const c = buildContainer({ title: 'Error', body: 'Channel or role not found.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        const reviewSelect = new StringSelectMenuBuilder()
          .setCustomId(`rolereq_review_${interaction.user.id}_${roleId}`)
          .setPlaceholder('Review this request...')
          .addOptions(
            new StringSelectMenuOptionBuilder().setLabel('Accept').setValue('accept').setDescription('Grant the role'),
            new StringSelectMenuOptionBuilder().setLabel('Decline').setValue('decline').setDescription('Reject the request'),
            new StringSelectMenuOptionBuilder().setLabel('Not now').setValue('later').setDescription('Review later'),
          );
        const reviewContainer = buildContainer({
          title: `Role Request: ${role.name}`,
          body:
            `**User**: <@${interaction.user.id}> (${interaction.user.tag})\n` +
            `**Role**: <@&${roleId}>\n\n` +
            `**Reason:**\n>>> ${reason}`,
          avatarUrl: interaction.user.displayAvatarURL(),
          sectionText: `Request from ${interaction.user.tag}`,
          guildId: interaction.guild.id,
        });
        reviewContainer.addActionRowComponents(new ActionRowBuilder().addComponents(reviewSelect));
        try {
          await requestChannel.send({ components: [reviewContainer], flags: [MessageFlags.IsComponentsV2] });
          const ok = buildContainer({ title: 'Request submitted', body: `Your request for <@&${roleId}> has been sent to staff.`, guildId: interaction.guild.id });
          await interaction.reply({ components: [ok], flags: [MessageFlags.IsComponentsV2], ephemeral: true, allowedMentions: { parse: [] } });
        } catch (e) {
          const c = buildContainer({ title: 'Error', body: `\`${e.message}\``, guildId: interaction.guild.id });
          await interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        return;
      }

      if (interaction.isStringSelectMenu() && interaction.customId.startsWith('rolereq_review_')) {
        const parts = interaction.customId.replace('rolereq_review_', '').split('_');
        const userId = parts[0];
        const roleId = parts[1];
        const decision = interaction.values[0];
        const modal = new ModalBuilder()
          .setCustomId(`rolereq_decision_${userId}_${roleId}_${decision}`)
          .setTitle(`Decision: ${decision}`);
        modal.addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('decision_reason')
            .setLabel('Reason for your decision')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(false)
            .setMaxLength(1000)
        ));
        await interaction.showModal(modal);
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('rolereq_decision_')) {
        const parts = interaction.customId.replace('rolereq_decision_', '').split('_');
        const userId = parts[0];
        const roleId = parts[1];
        const decision = parts[2];
        const reason = interaction.fields.getTextInputValue('decision_reason') || 'No reason provided.';
        const user = await interaction.guild.members.fetch(userId).catch(() => null);
        const role = interaction.guild.roles.cache.get(roleId);
        if (!user || !role) {
          const c = buildContainer({ title: 'Error', body: 'User or role not found.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        let resultBody = ''; let dmBody = '';
        if (decision === 'accept') {
          try {
            await user.roles.add(role);
            resultBody = `${EMOJIS.check} <@${userId}> has been granted <@&${roleId}>.\n\n**Reason:** ${reason}`;
            dmBody = `Your request for **${role.name}** has been **accepted**.\n\n**Reason:** ${reason}`;
          } catch (e) {
            resultBody = `${EMOJIS.cross} Failed to grant role: ${e.message}`;
            dmBody = `Your request for **${role.name}** could not be processed.`;
          }
        } else if (decision === 'decline') {
          resultBody = `${EMOJIS.cross} Request from <@${userId}> for <@&${roleId}> has been **declined**.\n\n**Reason:** ${reason}`;
          dmBody = `Your request for **${role.name}** has been **declined**.\n\n**Reason:** ${reason}`;
        } else {
          resultBody = `${EMOJIS.hourglass} Request from <@${userId}> for <@&${roleId}> will be reviewed later.\n\n**Note:** ${reason}`;
          dmBody = `Your request for **${role.name}** is being reviewed.`;
        }
        const updated = buildContainer({
          title: `Role Request: ${role.name} — ${decision.toUpperCase()}`,
          body: resultBody + `\n\n**Reviewed by:** <@${interaction.user.id}>`,
          guildId: interaction.guild.id,
        });
        try { await interaction.message.edit({ components: [updated], flags: [MessageFlags.IsComponentsV2] }); } catch {}
        try {
          const dm = buildContainer({ title: 'Role Request Decision', body: dmBody, guildId: interaction.guild.id });
          await user.send({ components: [dm], flags: [MessageFlags.IsComponentsV2] });
        } catch {}
        const ack = buildContainer({ title: 'Decision recorded', body: 'The user has been notified.', guildId: interaction.guild.id });
        await interaction.reply({ components: [ack], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }
    },
  },
];

async function postRoleReqPanel(interaction, state) {
  const panelCh = interaction.guild.channels.cache.get(state.panelChId);
  if (!panelCh) {
    const c = buildContainer({ title: 'Error', body: 'Panel channel not found.', guildId: interaction.guild.id });
    return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
  }

  const panel = new ContainerBuilder()
    .setAccentColor(0xffbc65)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## ${EMOJIS.custom_heart} __${interaction.guild.name}・Role Request Panel__`)
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    )
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent('- __Here you can request for some special roles, Special games roles (VIP Players...), Powers (Move/Mute...), and also remove some unwanted roles.__')
        )
        .setThumbnailAccessory(
          new ThumbnailBuilder().setURL('https://static2.klipy.com/ii/4e7bea9f7a3371424e6c16ebc93252fe/f7/09/ASNKRAlwkgYgK2zlHs0P.gif')
        )
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    )
    .addMediaGalleryComponents(...mediaGalleryStore.mediaGalleryComponents('role_request.panel'))
    .addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        '**' + EMOJIS.light + '・Powers:** __Unlock Some Special Abilities in The Server__\n\n' +
        '**' + EMOJIS.crown + '・Special Roles:** __Exclusive Titles Personally__\n\n' +
        '**' + EMOJIS.vrs_joy + '・Special Games Roles:** __Have Fun With Some Special Games Roles__\n\n' +
        '**' + EMOJIS.vrs_mark + '・Remove Roles:** __Remove These Non Wanted Roles__'
      )
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        EMOJIS.star + '・Click The Select Menu Below And Choose Category'
      )
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    );

  const select = new StringSelectMenuBuilder()
    .setCustomId('rolereq_select')
    .setPlaceholder('Select A Role Category');
  select.addOptions(
    new StringSelectMenuOptionBuilder()
      .setLabel('Powers Roles').setValue('Power Roles').setDescription('Unlock special server functionalities'),
    new StringSelectMenuOptionBuilder()
      .setLabel('Special Roles (Only Given By Owners)')
      .setValue('Special Roles')
      .setDescription('Request exclusive owner-assigned titles'),
    new StringSelectMenuOptionBuilder()
      .setLabel('Special Games Roles').setValue('Special Games Roles').setDescription('Request special game-related roles'),
    new StringSelectMenuOptionBuilder()
      .setLabel('Remove Role').setValue('Remove Role').setDescription('Remove one of your current roles')
  );
  panel.addActionRowComponents(new ActionRowBuilder().addComponents(select));
  addCopyrightFooter(panel);

  roleReqStore.setConfig(interaction.guild.id, {
    panelChannelId: state.panelChId,
    requestChannelId: state.requestChId,
    roles: state.validRoles,
    categories: state.categories,
    componentType: state.componentType,
    containerCode: state.containerCode,
  });

  const acknowledge = interaction.isModalSubmit()
    ? interaction.reply.bind(interaction)
    : interaction.update.bind(interaction);
  try {
    await panelCh.send({ components: [panel], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    wizard.delete(wkey(interaction.guild.id, interaction.user.id));
    const ok = buildContainer({
      title: EMOJIS.vrs_verif + '・Role request panel ready',
      setAccentColor: 0x48ff00,
      body: `**Panel**: <#${state.panelChId}>\n**Review**: <#${state.requestChId}>\n**Roles**: ${state.validRoles.length}\n**Type**: ${state.componentType === 'buttons' ? 'Buttons' : 'SelectMenu'}`,
      guildId: interaction.guild.id,
    });
    return acknowledge({ components: [ok], flags: [MessageFlags.IsComponentsV2] });
  } catch (e) {
    const c = buildContainer({ title: 'Error', body: `\`${e.message}\``, guildId: interaction.guild.id });
    return acknowledge({ components: [c], flags: [MessageFlags.IsComponentsV2] });
  }
}
