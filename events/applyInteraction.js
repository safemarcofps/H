'use strict';

const {
  Events, MessageFlags, PermissionFlagsBits,
  ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
} = require('discord.js');
const { buildContainer } = require('../lib/v2');
const extras = require('../lib/extras');

const ROLES = {
  staff:       { title: 'Staff Application',        q: ['Why do you want to be Staff?', 'Past moderation experience?', 'Timezone & availability?'] },
  designer:    { title: 'Designer Application',     q: ['Why do you want to be a Designer?', 'Portfolio link / examples', 'Tools you use'] },
  developer:   { title: 'Developer Application',    q: ['Why do you want to be a Developer?', 'Projects or examples', 'Languages / tools you use'] },
  event:       { title: 'Event Hoster Application', q: ['Why do you want to host events?', 'Type of events you want to run', 'Timezone & availability?'] },
  partnership: { title: 'Partnership Application',  q: ['Why do you want to partner with us?', 'What kind of collaboration are you proposing?', 'Your server / brand / contact details'] },
};

const PENDING = new Map();
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    try {

      if (interaction.isStringSelectMenu() && interaction.customId === 'apply_role_select') {
        const key = interaction.values[0];
        const cfg = ROLES[key];
        if (!cfg) return;
        const modal = new ModalBuilder()
          .setCustomId(`apply_form:${key}`)
          .setTitle(cfg.title.slice(0, 45));
        cfg.q.forEach((qText, i) => {
          modal.addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId(`q${i + 1}`)
                .setLabel(qText.slice(0, 45))
                .setStyle(i === 0 ? TextInputStyle.Paragraph : TextInputStyle.Short)
                .setRequired(true)
                .setMaxLength(i === 0 ? 1000 : 300),
            ),
          );
        });
        await interaction.showModal(modal);
        return;
      }

      if (interaction.isButton() && interaction.customId.startsWith('apply:')) {
        const key = interaction.customId.split(':')[1];
        const cfg = ROLES[key];
        if (!cfg) return;
        const modal = new ModalBuilder().setCustomId(`apply_form:${key}`).setTitle(cfg.title.slice(0, 45));
        cfg.q.forEach((qText, i) => {
          modal.addComponents(new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId(`q${i + 1}`).setLabel(qText.slice(0, 45))
              .setStyle(i === 0 ? TextInputStyle.Paragraph : TextInputStyle.Short)
              .setRequired(true).setMaxLength(i === 0 ? 1000 : 300),
          ));
        });
        await interaction.showModal(modal);
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('apply_form:')) {
        const key = interaction.customId.split(':')[1];
        const cfg = ROLES[key];
        if (!cfg) return;

        const reviewId = extras.getApplyReviewChannel(interaction.guild.id);
        if (!reviewId) {
          await interaction.reply({ content: 'No review channel configured. Ask an admin to run `+setup_apply #panel #review`.', flags: MessageFlags.Ephemeral });
          return;
        }
        const reviewCh = interaction.guild.channels.cache.get(reviewId);
        if (!reviewCh) {
          await interaction.reply({ content: 'Configured review channel not found.', flags: MessageFlags.Ephemeral });
          return;
        }

        const answers = cfg.q.map((qText, i) => ({
          q: qText, a: interaction.fields.getTextInputValue(`q${i + 1}`),
        }));
        const applyId = newId();
        PENDING.set(applyId, {
          applicantId: interaction.user.id,
          key,
          answers,
          guildId: interaction.guild.id,
        });

        const body =
          `**Applicant**: <@${interaction.user.id}>\n**ID**: \`${interaction.user.id}\`\n**Time**: <t:${Math.floor(Date.now() / 1000)}:F>\n\n` +
          answers.map(({ q, a }) => `**${q}**\n${a}`).join('\n\n');

        const c = buildContainer({
          title: `New ${cfg.title}`,
          body,
          guildId: interaction.guild.id,
        });

        const decisionSelect = new StringSelectMenuBuilder()
          .setCustomId(`apply_decide:${applyId}`)
          .setPlaceholder('Decision …')
          .addOptions(
            new StringSelectMenuOptionBuilder().setLabel('Accept').setValue('accept').setDescription('Approve this application'),
            new StringSelectMenuOptionBuilder().setLabel('Decline').setValue('decline').setDescription('Reject this application'),
            new StringSelectMenuOptionBuilder().setLabel('Not now').setValue('later').setDescription('Postpone・applicant may retry later'),
          );
        c.addActionRowComponents(new ActionRowBuilder().addComponents(decisionSelect));

        await reviewCh.send({
          components: [c],
          flags: [MessageFlags.IsComponentsV2],
          allowedMentions: { parse: [] },
        });
        await interaction.reply({ content: 'Your application has been submitted. You will receive an answer here on Your DM.', flags: MessageFlags.Ephemeral });
        return;
      }

      if (interaction.isStringSelectMenu() && interaction.customId.startsWith('apply_decide:')) {
        const applyId = interaction.customId.split(':')[1];
        const data = PENDING.get(applyId);
        if (!data) {
          await interaction.reply({ content: 'This application is no longer available (bot restart or already handled).', flags: MessageFlags.Ephemeral });
          return;
        }
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          await interaction.reply({ content: 'Only Administrators can decide applications.', flags: MessageFlags.Ephemeral });
          return;
        }
        const decision = interaction.values[0];
        const modal = new ModalBuilder()
          .setCustomId(`apply_reason:${applyId}:${decision}`)
          .setTitle(`Reason — ${decision.toUpperCase()}`.slice(0, 45))
          .addComponents(new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('reason')
              .setLabel('Reason / message for the applicant')
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(true)
              .setMaxLength(1000),
          ));
        await interaction.showModal(modal);
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('apply_reason:')) {
        const [, applyId, decision] = interaction.customId.split(':');
        const data = PENDING.get(applyId);
        if (!data) {
          await interaction.reply({ content: 'Application no longer available.', flags: MessageFlags.Ephemeral });
          return;
        }
        const reason = interaction.fields.getTextInputValue('reason');
        const cfg = ROLES[data.key] || { title: 'Application' };
        const verdict = decision === 'accept' ? 'ACCEPTED' : decision === 'decline' ? 'DECLINED' : 'POSTPONED';
        const guild = interaction.guild;

        const userDM = buildContainer({
          title: `Your ${cfg.title}・${verdict}`,
          accentColor: verdict === 'ACCEPTED' ? 0x48ff00 : verdict === 'DECLINED' ? 0xff0000 : 0xffbc65,
          body:
            `**Server**: ${guild.name}\n` +
            `**Decision**: \`${verdict}\`\n` +
            `**Time**: <t:${Math.floor(Date.now() / 1000)}:F>\n\n` +
            `**Reason / message**:\n${reason}\n\n` +
            (decision === 'later'
              ? '_You may apply again later. Watch the apply panel for updates._'
              : decision === 'accept'
                ? '_Welcome aboard! A staff member will reach out shortly._'
                : '_Thank you for applying. You are welcome to try again in the future._'),
          guildId: guild.id,
        });

        let dmOk = true;
        try {
          const u = await interaction.client.users.fetch(data.applicantId);
          await u.send({ components: [userDM], flags: [MessageFlags.IsComponentsV2] });
        } catch { dmOk = false; }

        try {
          if (interaction.message) {
            const decided = buildContainer({
              title: `${cfg.title} — ${verdict}`,
              body:
                `**Applicant**: <@${data.applicantId}>\n` +
                `**Decision**: \`${verdict}\`\n` +
                `**Reviewer**: <@${interaction.user.id}>\n` +
                `**Time**: <t:${Math.floor(Date.now() / 1000)}:F>\n\n` +
                `**Reason**:\n${reason}\n\n` +
                (dmOk ? '_Applicant was notified via DM._' : '_Could not DM the applicant (DMs closed)._'),
              guildId: guild.id,
            });
            await interaction.message.edit({
              components: [decided],
              flags: [MessageFlags.IsComponentsV2],
              allowedMentions: { parse: [] },
            }).catch(() => {});
          }
        } catch {}

        try {
          const modLogger = require('../lib/modLogger');
          await modLogger.log(guild, 'apply', {
            target: { id: data.applicantId, tag: data.applicantId, displayAvatarURL: () => null },
            moderator: interaction.user,
            reason,
            extra: { Role: cfg.title, Decision: verdict },
          });
        } catch {}

        PENDING.delete(applyId);
        await interaction.reply({ content: `Application **${verdict}**. ${dmOk ? 'User was DMed.' : 'User has DMs closed — they were not notified.'}`, flags: MessageFlags.Ephemeral });
        return;
      }
    } catch (e) {
      console.error('[applyInteraction error]', e);
      try {
        if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
          await interaction.reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral });
        }
      } catch {  }
    }
  },
};
