'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

async function resolveTarget(message, args, client) {
  const mentioned = message.mentions.users.first();
  if (mentioned) return mentioned;
  const idMatch = (args[0] || '').match(/\d{15,22}/);
  if (idMatch) {
    try { return await client.users.fetch(idMatch[0]); } catch { return null; }
  }
  return null;
}

module.exports = {
  name: 'unwarn',
  description: 'Removes a warning by case id. Usage: +unwarn <@user|id> <case_id>',
  async execute(message, args, client) {
    if (!message.guild) {
      const c = buildContainer({ title: 'unwarn', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    if (!isAdminEnv && !message.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      const c = buildContainer({ title: 'unwarn', body: 'You need the **Moderate Members** permission to use this command.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const target = await resolveTarget(message, args, client);
    const caseId = (args[1] || '').trim();

    if (!target || !caseId) {
      const c = buildContainer({
        title: 'unwarn',
        body: 'Please mention a user (or provide an ID) **and** a case id.\n\n`+unwarn <@user|user_id> <case_id>`',
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    if (target.id === message.author.id) {
      const c = buildContainer({ title: 'unwarn', body: 'You cannot remove warnings from yourself.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    if (target.id === client.user.id) {
      const c = buildContainer({ title: 'unwarn', body: 'I do not have any warnings to remove.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    try {
      const ok = extras.removeWarn(message.guild.id, target.id, caseId);
      if (!ok) {
        const c = buildContainer({
          title: 'unwarn',
          sectionText: `**User**: <@${target.id}>\n**ID**: \`${target.id}\``,
          avatarUrl: target.displayAvatarURL({ size: 1024, extension: 'png' }),
          body: `No warning with case id \`${caseId}\` was found for <@${target.id}>.`,
        });
        return message.reply({
          components: [c],
          flags: [MessageFlags.IsComponentsV2],
          allowedMentions: { parse: [] },
        });
      }

      const remaining = extras.getWarns(message.guild.id, target.id).length;

      try {
        const dm = buildContainer({
          title: `${EMOJIS.vrs_verif}・A warning was removed in ${message.guild.name}`,
          avatarUrl: message.guild.iconURL({ size: 256 }) || undefined,
          sectionText: message.guild.iconURL() ? `**Server**: ${message.guild.name}` : null,
          accentColor: 0x48ff00,
          body: [
            `**Case ID**: \`${caseId}\``,
            `**Remaining Warns**: ${remaining}`,
            `**Time**: <t:${Math.floor(Date.now() / 1000)}:F>`,
          ].join('\n'),
        });
        await target.send({ components: [dm], flags: [MessageFlags.IsComponentsV2] });
      } catch {  }

      try {
        await require('../../lib/modLogger').log(message.guild, 'unwarn', {
          target,
          moderator: message.author,
          extra: { 'Case ID': `\`${caseId}\``, 'Remaining Warns': remaining },
        });
      } catch {}

      const c = buildContainer({
        title: EMOJIS.vrs_verif + '・Warning removed',
        sectionText: `**User**: <@${target.id}>\n**ID**: \`${target.id}\``,
        avatarUrl: target.displayAvatarURL({ size: 1024, extension: 'png' }),
        accentColor: 0x48ff00,
        body: [
          `**Moderator**: <@${message.author.id}>`,
          `**Case ID**: \`${caseId}\``,
          `**Remaining Warns**: ${remaining}`,
          `**Time**: <t:${Math.floor(Date.now() / 1000)}:F>`,
        ].join('\n'),
      });
      return message.reply({
        components: [c],
        flags: [MessageFlags.IsComponentsV2],
        allowedMentions: { parse: [] },
      });
    } catch (e) {
      console.error('[unwarn] error:', e);
      const c = buildContainer({
        title: EMOJIS.vrs_reject + '・unwarn failed',
        accentColor: 0xff0000,
        body: `Could not remove warning from <@${target.id}>.\n\nError: \`${e.message}\``,
      });
      return message.reply({
        components: [c],
        flags: [MessageFlags.IsComponentsV2],
        allowedMentions: { parse: [] },
      });
    }
  },
};
