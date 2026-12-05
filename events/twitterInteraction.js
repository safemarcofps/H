'use strict';

const {
  ModalBuilder, TextInputBuilder, TextInputStyle,
  ActionRowBuilder, MessageFlags, AttachmentBuilder,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
  ButtonBuilder, ButtonStyle,
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize,
} = require('discord.js');
const EMOJI_CATALOG = require('../lib/emojis.json');
const { buildContainer, buildCustomContainer, addCopyrightFooter } = require('../lib/v2');
const twitterStore = require('../lib/twitterStore');
const tweetImage = require('../lib/tweetImage');
const mediaGalleryStore = require('../lib/mediaGalleryStore');

const xwiWizard = new Map();
function wkey(g, u) { return `${g}:${u}`; }

module.exports = {
  name: 'interactionCreate',
  async execute(interaction, client) {

    if (interaction.isButton() && interaction.customId === 'xtwi_setup_btn') {
      const modal = new ModalBuilder()
        .setCustomId('xtwi_container_modal')
        .setTitle('Herox X — Step 1/3: Container');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('xtwi_container_code')
            .setLabel('Panel content (text or JS code)')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('# Herox X\nClick the button below to send a tweet.')
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('xtwi_placeholder')
            .setLabel('SelectMenu placeholder (if using menu)')
            .setStyle(TextInputStyle.Short)
            .setValue('Choose an action...')
            .setRequired(false)
        )
      );
      await interaction.showModal(modal);
      return;
    }

    if (interaction.isModalSubmit() && interaction.customId === 'xtwi_container_modal') {
      const containerCode = interaction.fields.getTextInputValue('xtwi_container_code').trim();
      const placeholder = interaction.fields.getTextInputValue('xtwi_placeholder') || 'Choose an action...';

      const preview = buildCustomContainer(containerCode, interaction.guild.id);
      if (!preview.ok) {
        const c = buildContainer({ title: 'Container Code Error', body: `Error:\n\`\`\`${preview.error}\`\`\`\n\nFix and try again.`, guildId: interaction.guild.id });
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }

      const config = twitterStore.getConfig(interaction.guild.id);
      if (!config) {
        const c = buildContainer({ title: 'Error', body: 'Run +set_Xtwi #panel #twitter first.', guildId: interaction.guild.id });
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }

      xwiWizard.set(wkey(interaction.guild.id, interaction.user.id), { containerCode, placeholder });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('xtwi_use_buttons').setLabel('Use Buttons').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('xtwi_use_selectmenu').setLabel('Use SelectMenu').setStyle(ButtonStyle.Secondary),
      );
      const c = buildContainer({
        title: `Step 1/3 ${EMOJI_CATALOG.unicode_2713} — Step 2/3: Component Type`,
        body: 'Container code accepted!\n\nNow choose: should users interact via **Buttons** or a **SelectMenu**?',
        guildId: interaction.guild.id,
      });
      c.addActionRowComponents(row);
      return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
    }

    if (interaction.isButton() && (interaction.customId === 'xtwi_use_buttons' || interaction.customId === 'xtwi_use_selectmenu')) {
      const state = xwiWizard.get(wkey(interaction.guild.id, interaction.user.id));
      if (!state) {
        const c = buildContainer({ title: 'Error', body: 'Session expired. Run +set_Xtwi again.', guildId: interaction.guild.id });
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }
      state.componentType = interaction.customId === 'xtwi_use_buttons' ? 'buttons' : 'selectmenu';
      xwiWizard.set(wkey(interaction.guild.id, interaction.user.id), state);

      const config = twitterStore.getConfig(interaction.guild.id);
      if (!config) {
        const c = buildContainer({ title: 'Error', body: 'Run +set_Xtwi first.', guildId: interaction.guild.id });
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }

      const panelCh = interaction.guild.channels.cache.get(config.panelChannelId);
      if (!panelCh) {
        const c = buildContainer({ title: 'Error', body: 'Panel channel not found.', guildId: interaction.guild.id });
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }

      const built = buildCustomContainer(state.containerCode, interaction.guild.id);
      if (!built.ok) {
        const c = buildContainer({ title: 'Error', body: `\`${built.error}\``, guildId: interaction.guild.id });
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }

      const panel = built.container;

      if (state.componentType === 'buttons') {
        panel.addActionRowComponents(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId('xtwi_send_btn')
              .setLabel('Send a Tweet')
              .setStyle(ButtonStyle.Secondary)
          )
        );
      } else {
        const select = new StringSelectMenuBuilder()
          .setCustomId('twitter_send_select')
          .setPlaceholder(state.placeholder)
          .addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel('Send a Tweet').setValue('send_tweet')
              .setDescription('Post a new tweet to the channel'),
          );
        panel.addActionRowComponents(new ActionRowBuilder().addComponents(select));
      }

      try {
        await panelCh.send({ components: [panel], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
        xwiWizard.delete(wkey(interaction.guild.id, interaction.user.id));
        const ok = buildContainer({
          title: `Herox X panel ready ${EMOJI_CATALOG.unicode_2713}`,
          body: `**Panel**: <#${config.panelChannelId}>\n**Tweets**: <#${config.twitterChannelId}>\n**Type**: ${state.componentType === 'buttons' ? 'Buttons' : 'SelectMenu'}`,
          guildId: interaction.guild.id,
        });
        return interaction.update({ components: [ok], flags: [MessageFlags.IsComponentsV2] });
      } catch (e) {
        const c = buildContainer({ title: 'Error', body: `\`${e.message}\``, guildId: interaction.guild.id });
        return interaction.update({ components: [c], flags: [MessageFlags.IsComponentsV2] });
      }
    }

    if (interaction.isButton() && interaction.customId === 'xtwi_send_btn') {
      await openTweetModal(interaction);
      return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'twitter_send_select') {
      if (interaction.values[0] === 'send_tweet') await openTweetModal(interaction);
      return;
    }

    if (interaction.isModalSubmit() && interaction.customId === 'twitter_tweet_modal') {
      const content = interaction.fields.getTextInputValue('tweet_content');
      const config = twitterStore.getConfig(interaction.guild.id);

      if (!config || !config.twitterChannelId) {
        const c = buildContainer({ title: 'Error', body: 'Herox X system is not configured properly.', guildId: interaction.guild.id });
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }

      const twitterChannel = interaction.guild.channels.cache.get(config.twitterChannelId);
      if (!twitterChannel) {
        const c = buildContainer({ title: 'Error', body: 'Twitter channel not found.', guildId: interaction.guild.id });
        return interaction.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], ephemeral: true });
      }

      await interaction.deferReply({ ephemeral: true });

      const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
      const displayName = (member && member.displayName) || interaction.user.globalName || interaction.user.username;
      const username = interaction.user.username;
      const avatarUrl = interaction.user.displayAvatarURL({ extension: 'png', size: 256 });

      let imageBuffer = null;
      try {
        if (tweetImage.isAvailable()) {
          imageBuffer = await tweetImage.renderTweetImage({
            displayName, username, avatarUrl, content,
          });
        }
      } catch (e) {
        console.error('[twitterInteraction] image render error:', e);
        imageBuffer = null;
      }

      try {
        if (imageBuffer) {
          const file = new AttachmentBuilder(imageBuffer, { name: 'tweet.png' });

          const extras = require('../lib/extras');
          const accentColor = extras.getTheme ? extras.getTheme(interaction.guild.id) : 0x000000;

          const tweetContainer = new ContainerBuilder().setAccentColor(accentColor ?? 0x000000);

          tweetContainer.addTextDisplayComponents(
            new TextDisplayBuilder().setContent(`## <@${interaction.user.id}>'s Tweet`)
          );
          tweetContainer.addSeparatorComponents(
            new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
          );
          tweetContainer.addMediaGalleryComponents(...mediaGalleryStore.mediaGalleryComponents('twitter.rendered', ['attachment://tweet.png']));
          addCopyrightFooter(tweetContainer);

          await twitterChannel.send({
            components: [tweetContainer],
            flags: [MessageFlags.IsComponentsV2],
            files: [file],
            allowedMentions: { parse: [] },
          });
        } else {
          const extras = require('../lib/extras');
          const accentColor = extras.getTheme ? extras.getTheme(interaction.guild.id) : 0x000000;

          const tweetContainer = new ContainerBuilder().setAccentColor(accentColor ?? 0x000000);
          tweetContainer.addTextDisplayComponents(
            new TextDisplayBuilder().setContent(`## <@${interaction.user.id}>'s Tweet`)
          );
          tweetContainer.addSeparatorComponents(
            new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
          );
          tweetContainer.addTextDisplayComponents(
            new TextDisplayBuilder().setContent(content)
          );
          tweetContainer.addSeparatorComponents(
            new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
          );
          tweetContainer.addMediaGalleryComponents(...mediaGalleryStore.mediaGalleryComponents('twitter.fallback'));
          addCopyrightFooter(tweetContainer);

          await twitterChannel.send({
            components: [tweetContainer],
            flags: [MessageFlags.IsComponentsV2],
            allowedMentions: { parse: [] },
          });
        }

        const success = buildContainer({
          title: 'Tweet posted',
          body: 'Your tweet has been posted in the Herox X channel.',
          guildId: interaction.guild.id,
        });
        await interaction.editReply({ components: [success], flags: [MessageFlags.IsComponentsV2] });
      } catch (e) {
        console.error('[twitterInteraction] send error:', e);
        const error = buildContainer({
          title: 'Error',
          body: `Could not post tweet.\n\nError: \`${e.message}\``,
          guildId: interaction.guild.id,
        });
        await interaction.editReply({ components: [error], flags: [MessageFlags.IsComponentsV2] });
      }
    }
  },
};

async function openTweetModal(interaction) {
  const modal = new ModalBuilder()
    .setCustomId('twitter_tweet_modal')
    .setTitle('Herox X — Send a Tweet');
  const input = new TextInputBuilder()
    .setCustomId('tweet_content')
    .setLabel('What do you want to tweet?')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Write your tweet here...')
    .setRequired(true)
    .setMaxLength(2000);
  modal.addComponents(new ActionRowBuilder().addComponents(input));
  await interaction.showModal(modal);
}
