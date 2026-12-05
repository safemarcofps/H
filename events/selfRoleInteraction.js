'use strict';
const EMOJIS = require('../lib/emojis.json');

const {
  MessageFlags, ChannelType,
  ActionRowBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { buildContainer } = require('../lib/v2');
const selfRoleStore = require('../lib/selfRoleStore');
const mediaGalleryStore = require('../lib/mediaGalleryStore');

const wizard = new Map();
const CATEGORIES = {
  games: { label: 'Game Roles', question: 'Do you play any games?', placeholder: 'Select A Game Role!', type: 'selectmenu', icon: EMOJIS.custom_heart },
  colors: { label: 'Colors Roles', question: 'Choose your favorite color!', placeholder: 'Select A Colors Role!', type: 'selectmenu', icon: EMOJIS.custom_heart },
  situation: { label: 'Situation Roles', question: 'Choose your situation roles!', placeholder: 'Select A Situation Role!', type: 'selectmenu', icon: EMOJIS.custom_heart },
  personality: { label: 'Personality Roles', question: 'Choose your personality!', placeholder: 'Select A Personality Role!', type: 'selectmenu', icon: EMOJIS.custom_heart },
  continents: { label: 'Continents Roles', question: 'Which continent are you from?', type: 'buttons', icon: EMOJIS.custom_heart },
  gender: { label: 'Gender Roles', question: "What's your gender?", type: 'buttons', icon: EMOJIS.custom_heart },
  age: { label: 'Age Roles', question: 'How old are you?', type: 'buttons', icon: EMOJIS.custom_heart },
};
function wkey(g, u) { return `${g}:${u}`; }

module.exports = [
  {
    name: 'interactionCreate',
    async execute(interaction) {

      if (interaction.isButton() && interaction.customId === 'selfrole_setup_btn') {
        return interaction.reply({
          components: [createSetupPanel(interaction.guild.id, interaction.user.id)],
          flags: [MessageFlags.IsComponentsV2], ephemeral: true,
        });
      }

      if (interaction.isModalSubmit() && interaction.customId === 'selfrole_channel_modal') {
        const channelId = interaction.fields.getTextInputValue('sr_channel').trim();
        const channel = interaction.guild.channels.cache.get(channelId);
        if (!channel || channel.type !== ChannelType.GuildText) {
          const c = buildContainer({ title: 'Error', body: 'Invalid channel ID.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }

        const state = wizard.get(wkey(interaction.guild.id, interaction.user.id));
        if (!state) return replyError(interaction, 'Session expired. Run +set_SR again.');
        const configuredCategories = Object.keys(CATEGORIES).filter(category => state.categories[category]);
        if (!configuredCategories.length) {
          return interaction.reply({
            components: [buildContainer({
              title: 'No Self-Roles Configured',
              body: 'Configure at least one category before deploying self-roles.',
              guildId: interaction.guild.id,
            })],
            flags: [MessageFlags.IsComponentsV2], ephemeral: true,
          });
        }

        state.channelId = channelId;
        wizard.set(wkey(interaction.guild.id, interaction.user.id), state);
        return deploySelfRolePanels(interaction, state);
      }

      if (interaction.isButton() && interaction.customId.startsWith('selfrole_category_')) {
        const state = wizard.get(wkey(interaction.guild.id, interaction.user.id));
        if (!state) {
          return replyError(interaction, 'Session expired. Run +set_SR again.');
        }
        const category = interaction.customId.replace('selfrole_category_', '');
        if (!CATEGORIES[category]) return replyError(interaction, 'Unknown self-role category.');
        const modal = new ModalBuilder()
          .setCustomId(`selfrole_category_${category}_modal`)
          .setTitle(`${CATEGORIES[category].label}: Role IDs`);
        modal.addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('sr_category_roles')
            .setLabel('Role IDs (comma separated)')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('123456789012345678, 987654321098765432')
            .setRequired(true)
        ), new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('sr_category_banner')
            .setLabel('Custom banner URL (optional)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('https://example.com/banner.png')
            .setRequired(false)
        ));
        return interaction.showModal(modal);
      }

      if (interaction.isButton() && interaction.customId === 'selfrole_deploy') {
        const state = wizard.get(wkey(interaction.guild.id, interaction.user.id));
        if (!state) return replyError(interaction, 'Session expired. Run +set_SR again.');
        const modal = new ModalBuilder()
          .setCustomId('selfrole_channel_modal')
          .setTitle('Self-Roles: Choose Channel');
        modal.addComponents(new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('sr_channel')
            .setLabel('Channel ID where panels are posted')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('123456789012345678')
            .setRequired(true)
        ));
        return interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('selfrole_category_') && interaction.customId.endsWith('_modal')) {
        const category = interaction.customId.replace('selfrole_category_', '').replace('_modal', '');
        const state = wizard.get(wkey(interaction.guild.id, interaction.user.id));
        if (!state || !CATEGORIES[category]) return replyError(interaction, 'Session expired. Run +set_SR again.');
        const rolesRaw = interaction.fields.getTextInputValue('sr_category_roles');
        const bannerRaw = interaction.fields.getTextInputValue('sr_category_banner').trim();
        const validRoles = rolesRaw.split(',').map(id => id.trim()).filter(id => /^\d{15,22}$/.test(id))
          .map(id => interaction.guild.roles.cache.get(id)).filter(Boolean)
          .map(role => ({ id: role.id, name: role.name }));
        if (!validRoles.length) return replyError(interaction, 'No valid roles found for that category.');
        let bannerUrl = '';
        if (bannerRaw) {
          try {
            const parsed = new URL(bannerRaw);
            if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('unsupported protocol');
            bannerUrl = parsed.toString();
          } catch {
            return replyError(interaction, 'The banner URL must be a valid http or https URL.');
          }
        }
        state.categories[category] = validRoles;
        state.banners = state.banners || {};
        state.banners[category] = bannerUrl;
        wizard.set(wkey(interaction.guild.id, interaction.user.id), state);
        return replyOrUpdate(interaction, [buildCategorySetup(interaction.guild.id, interaction.user.id)]);
      }

      if (interaction.isButton() && interaction.customId.startsWith('selfrole_btn_')) {
        const [, , panelId, roleId] = interaction.customId.split('_');
        const panel = selfRoleStore.getPanel(interaction.guild.id, `sr_${panelId}`) ||
                      selfRoleStore.getAllPanels(interaction.guild.id).find(p =>
                        p.roles && p.roles.some(r => r.id === roleId)
                      );
        if (!panel) {
          const c = buildContainer({ title: 'Error', body: 'Panel not found.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        const role = interaction.guild.roles.cache.get(roleId);
        if (!role) {
          const c = buildContainer({ title: 'Error', body: 'Role not found.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        const member = interaction.member;
        try {
          if (member.roles.cache.has(roleId)) {
            await member.roles.remove(role);
            const c = buildContainer({ title: 'Role Removed', body: `Removed **${role.name}**.`, guildId: interaction.guild.id });
            return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
          } else {
            await member.roles.add(role);
            const c = buildContainer({ title: 'Role Added', body: `Added **${role.name}**.`, guildId: interaction.guild.id });
            return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
          }
        } catch (e) {
          const c = buildContainer({ title: 'Error', body: `Could not toggle role: \`${e.message}\``, guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
      }

      if (interaction.isStringSelectMenu() && interaction.customId.startsWith('selfrole_select_')) {
        const panelId = interaction.customId.replace('selfrole_select_', '');
        const panel = selfRoleStore.getPanel(interaction.guild.id, panelId);
        if (!panel) {
          const c = buildContainer({ title: 'Error', body: 'Self-role panel not found.', guildId: interaction.guild.id });
          return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
        }
        const selectedRoleIds = interaction.values;
        const member = interaction.member;
        const added = []; const removed = []; const failed = [];
        for (const r of panel.roles) {
          const role = interaction.guild.roles.cache.get(r.id);
          if (!role) continue;
          const hasRole = member.roles.cache.has(r.id);
          const shouldHave = selectedRoleIds.includes(r.id);
          try {
            if (shouldHave && !hasRole) { await member.roles.add(role); added.push(role.name); }
            else if (!shouldHave && hasRole) { await member.roles.remove(role); removed.push(role.name); }
          } catch { failed.push(role.name); }
        }
        let body = '';
        if (added.length) body += `**Added:**\n${added.map(r => `• ${r}`).join('\n')}\n\n`;
        if (removed.length) body += `**Removed:**\n${removed.map(r => `• ${r}`).join('\n')}\n\n`;
        if (failed.length) body += `**Failed:**\n${failed.map(r => `• ${r}`).join('\n')}\n\n`;
        if (!body) body = 'No changes made.';
        const c = buildContainer({ title: 'Self Roles Updated', body: body.trim(), guildId: interaction.guild.id });
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }
    },
  },
];

function replyError(interaction, body) {
  const c = buildContainer({ title: 'Error', body, guildId: interaction.guild.id });
  return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
}

function replyOrUpdate(interaction, components, extra = {}) {
  const payload = {
    components,
    flags: [MessageFlags.IsComponentsV2],
    ...extra,
  };

  if (interaction && interaction.isModalSubmit() &&
      typeof interaction.isFromMessage === 'function' && interaction.isFromMessage()) {
    return interaction.update(payload);
  }

  if (interaction && interaction.isModalSubmit()) {
    return interaction.reply({ ...payload, ephemeral: true });
  }

  if (interaction && typeof interaction.update === 'function') {
    return interaction.update(payload);
  }

  return interaction.reply({ ...payload, ephemeral: true });
}

function createSetupPanel(guildId, userId) {
  wizard.set(wkey(guildId, userId), { categories: {} });
  return buildCategorySetup(guildId, userId);
}

function buildCategorySetup(guildId, userId) {
  const state = wizard.get(wkey(guildId, userId));
  const rows = [];
  let row = new ActionRowBuilder();
  for (const category of Object.keys(CATEGORIES)) {
    if (row.components.length === 5) {
      rows.push(row);
      row = new ActionRowBuilder();
    }
    const configured = state.categories[category];
    row.addComponents(new ButtonBuilder()
      .setCustomId(`selfrole_category_${category}`)
      .setLabel(`${CATEGORIES[category].label}${configured ? ` ${EMOJIS.unicode_2713}` : ''}`.slice(0, 80))
      .setStyle(configured ? ButtonStyle.Success : ButtonStyle.Secondary));
  }
  if (row.components.length) rows.push(row);
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('selfrole_deploy').setLabel('Deploy All Panels').setStyle(ButtonStyle.Secondary)
  ));

  const configured = Object.keys(CATEGORIES).filter(category => state.categories[category]).length;
  const c = buildContainer({
    title: 'Configure Self-Roles',
    body: `Choose a category and enter its role IDs.\n\nConfigured: **${configured}/${Object.keys(CATEGORIES).length}**\n\nGames, Colors, Situation, and Personality use select menus. Gender and Age use buttons. You can deploy any configured categories.`,
    guildId,
  });
  for (const actionRow of rows) c.addActionRowComponents(actionRow);
  return c;
}

module.exports.createSetupPanel = createSetupPanel;

async function deploySelfRolePanels(interaction, state) {
  const channel = interaction.guild.channels.cache.get(state.channelId);
  if (!channel) {
    return replyError(interaction, 'Channel not found.');
  }

  try {
    for (const [category, config] of Object.entries(CATEGORIES)) {
      if (!state.categories[category]) continue;
      const roles = state.categories[category].slice(0, 25);
      const panelId = `sr_${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
      const panel = buildContainer({
        title: `${config.icon} : ${config.label}`,
        body: `__${config.question}__`,
        mediaUrl: state.banners && state.banners[category],
        mediaGalleryId: `server_roles.${category}`,
        guildId: interaction.guild.id,
      });
      selfRoleStore.addPanel(interaction.guild.id, {
        panelId,
        channelId: state.channelId,
        roles,
        placeholder: config.placeholder,
        componentType: config.type,
        category,
        bannerUrl: state.banners && state.banners[category],
      });

      if (config.type === 'buttons') {
        const chunks = [];
        for (let i = 0; i < roles.length; i += 5) chunks.push(roles.slice(i, i + 5));
        for (const chunk of chunks) {
          const row = new ActionRowBuilder();
          for (const role of chunk) {
            row.addComponents(new ButtonBuilder()
              .setCustomId(`selfrole_btn_${panelId.replace('sr_', '')}_${role.id}`)
              .setLabel(`• ${role.name}`.slice(0, 80))
              .setStyle(ButtonStyle.Secondary));
          }
          panel.addActionRowComponents(row);
        }
      } else {
        const select = new StringSelectMenuBuilder()
          .setCustomId(`selfrole_select_${panelId}`)
          .setPlaceholder(config.placeholder)
          .setMinValues(0)
          .setMaxValues(roles.length);
        for (const role of roles) {
          select.addOptions(new StringSelectMenuOptionBuilder()
            .setLabel(role.name)
            .setValue(role.id)
            .setDescription(`Toggle ${role.name} role`));
        }
        panel.addActionRowComponents(new ActionRowBuilder().addComponents(select));
      }

      await channel.send({ components: [panel], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    wizard.delete(wkey(interaction.guild.id, interaction.user.id));
    const allPanels = selfRoleStore.getAllPanels(interaction.guild.id);
    const ok = buildContainer({
      title: 'Self-role panels deployed',
      body: `Deployed **${Object.keys(state.categories).length}** self-role panels in <#${state.channelId}>.\n\nTotal panels in this server: **${allPanels.length}**`,
      guildId: interaction.guild.id,
    });
    return replyOrUpdate(interaction, [ok]);
  } catch (e) {
    return replyOrUpdate(interaction, [
      buildContainer({ title: 'Error', body: `\`${e.message}\``, guildId: interaction.guild.id }),
    ]);
  }
}
