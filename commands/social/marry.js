'use strict';
const EMOJIS = require('../../lib/emojis.json');

const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
} = require('discord.js');

const { addCopyrightFooter } = require('../../lib/v2');
const mediaGalleryStore = require('../../lib/mediaGalleryStore');
const tenor = require('../../lib/tenorGifs');
const extras = require('../../lib/extras');

const ACCENT_PROPOSE = 0xffbc65;
const ACCENT_OK = 0x48ff00;
const ACCENT_NO = 0xff0000;

function plainReply(message, body, color = ACCENT_NO) {
  const c = new ContainerBuilder()
    .setAccentColor(color)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(body));
  addCopyrightFooter(c);
  return message.reply({
    components: [c],
    flags: [MessageFlags.IsComponentsV2],
    allowedMentions: { parse: [] },
  });
}

async function buildResultContainer({ accepted, reason, senderId, targetId }) {
  const gif = await tenor.getRandom('marry');
  const container = new ContainerBuilder()
    .setAccentColor(accepted ? ACCENT_OK : ACCENT_NO)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(accepted ? '## ' + EMOJIS.vrs_verif + '・Proposal Accepted' : '## ' + EMOJIS.vrs_reject + '・Proposal Declined')
    )
    .addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        accepted
          ? `<@${targetId}> said **yes** to <@${senderId}>!\n\n**Reason:**\n> ${reason}`
          : `<@${targetId}> said **no** to <@${senderId}>.\n\n**Reason:**\n> ${reason}`
      )
    );
  const resultGallery = mediaGalleryStore.mediaGalleryComponents('marry.result', gif ? [gif] : []);
  if (resultGallery.length) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Large)
    );
    container.addMediaGalleryComponents(...resultGallery);
  }
  addCopyrightFooter(container);
  return container;
}

module.exports = {
  name: 'marry',
  description: 'Propose to a user. They get a DM and must accept/decline with a reason. Usage: +marry @user',
  async execute(message, args) {
    if (!message.guild) {
      return plainReply(message, 'This command can only be used in a server.');
    }

    const target =
      message.mentions.members.first() ||
      (args[0] && (await message.guild.members.fetch(args[0]).catch(() => null)));

    if (!target) return plainReply(message, EMOJIS.cross_mark + ' Mention someone to marry.');
    if (target.id === message.author.id) return plainReply(message, EMOJIS.cross_mark + ' You cannot marry yourself.');
    if (target.user.bot) return plainReply(message, EMOJIS.cross_mark + ' You cannot marry a bot.');

    const gid = message.guild.id;
    if (extras.getMarriage(gid, message.author.id)) {
      return plainReply(message, EMOJIS.cross_mark + ' You are already married. Use `+divorce` first.');
    }
    if (extras.getMarriage(gid, target.id)) {
      return plainReply(message, `${EMOJIS.cross_mark} <@${target.id}> is already married.`);
    }

    const senderId = message.author.id;
    const targetId = target.id;
    const stamp = Date.now().toString(36);
    const acceptId = `marry_accept_${stamp}`;
    const declineId = `marry_decline_${stamp}`;
    const modalId = `marry_modal_${stamp}`;

    const gif = await tenor.getRandom('marry');

    const proposal = new ContainerBuilder()
      .setAccentColor(ACCENT_PROPOSE)
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('## Marriage Proposal'))
      .addSeparatorComponents(
        new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
      )
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `**${message.author.tag}** has proposed to you in **${message.guild.name}**.\n\nDo you accept their proposal? You must give a reason for your answer.`
        )
      );

    const proposalGallery = mediaGalleryStore.mediaGalleryComponents('marry.proposal', gif ? [gif] : []);
    if (proposalGallery.length) {
      proposal.addSeparatorComponents(
        new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Large)
      );
      proposal.addMediaGalleryComponents(...proposalGallery);
    }

    proposal.addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    );
    proposal.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(acceptId).setLabel('Accept').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(declineId).setLabel('Decline').setStyle(ButtonStyle.Danger)
      )
    );

    addCopyrightFooter(proposal);

    let dmMsg;
    try {
      dmMsg = await target.send({
        components: [proposal],
        flags: [MessageFlags.IsComponentsV2],
      });
    } catch {
      return plainReply(message, `${EMOJIS.cross_mark} I cannot DM <@${target.id}>. They might have DMs disabled.`);
    }

    await plainReply(
      message,
      `${EMOJIS.check_mark} Proposal sent to <@${target.id}> via DM. Waiting for their response…`,
      ACCENT_PROPOSE
    );

    let buttonInter;
    try {
      buttonInter = await dmMsg.awaitMessageComponent({
        filter: (i) => i.user.id === targetId && (i.customId === acceptId || i.customId === declineId),
        time: 10 * 60 * 1000,
      });
    } catch {
      try {
        await message.author.send(`<@${targetId}> did not respond to your marriage proposal in time.`);
      } catch {}
      return;
    }

    const accepted = buttonInter.customId === acceptId;

    const modal = new ModalBuilder()
      .setCustomId(modalId)
      .setTitle(accepted ? 'Why do you accept?' : 'Why do you decline?')
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('reason')
            .setLabel('Your reason')
            .setStyle(TextInputStyle.Paragraph)
            .setMinLength(1)
            .setMaxLength(500)
            .setRequired(true)
        )
      );

    try {
      await buttonInter.showModal(modal);
    } catch (e) {
      console.error('[marry] showModal error:', e?.message);
      return;
    }

    let modalSubmit;
    try {
      modalSubmit = await buttonInter.awaitModalSubmit({
        filter: (i) => i.user.id === targetId && i.customId === modalId,
        time: 10 * 60 * 1000,
      });
    } catch {
      try {
        await message.author.send(
          `<@${targetId}> opened the response form but did not submit it in time.`
        );
      } catch {}
      return;
    }

    const reason = modalSubmit.fields.getTextInputValue('reason').trim();

    let finalAccepted = accepted;
    if (accepted) {
      const ok = extras.marry(gid, senderId, targetId);
      if (!ok) finalAccepted = false;
    }

    const ackContainer = new ContainerBuilder()
      .setAccentColor(finalAccepted ? ACCENT_OK : ACCENT_NO)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          finalAccepted
            ? 'Your **acceptance** has been delivered to the proposer.'
            : accepted
              ? 'I could not finalize the marriage (one of you is already married). Your reply was forwarded.'
              : 'Your **decline** has been delivered to the proposer.'
        )
      );
    addCopyrightFooter(ackContainer);
    try {
      await modalSubmit.reply({
        components: [ackContainer],
        flags: [MessageFlags.IsComponentsV2],
      });
    } catch {}

    const resultContainer = await buildResultContainer({
      accepted: finalAccepted,
      reason,
      senderId,
      targetId,
    });
    try {
      await message.author.send({
        components: [resultContainer],
        flags: [MessageFlags.IsComponentsV2],
      });
    } catch {

      try {
        await message.channel.send({
          content: `<@${senderId}>`,
          components: [resultContainer],
          flags: [MessageFlags.IsComponentsV2],
          allowedMentions: { users: [senderId] },
        });
      } catch {}
    }

    if (finalAccepted) {
      const publicContainer = new ContainerBuilder()
        .setAccentColor(ACCENT_OK)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent('## A new marriage!'))
        .addSeparatorComponents(
          new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
        )
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            `<@${senderId}> and <@${targetId}> are now married! ${EMOJIS.ring}`
          )
        );
      const acceptedGallery = mediaGalleryStore.mediaGalleryComponents('marry.accepted', gif ? [gif] : []);
      if (acceptedGallery.length) {
        publicContainer.addSeparatorComponents(
          new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Large)
        );
        publicContainer.addMediaGalleryComponents(...acceptedGallery);
      }
      addCopyrightFooter(publicContainer);
      try {
        await message.channel.send({
          components: [publicContainer],
          flags: [MessageFlags.IsComponentsV2],
          allowedMentions: { parse: [] },
        });
      } catch {}
    }
  },
};
