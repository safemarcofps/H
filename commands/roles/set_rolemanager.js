'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const extras = require('../../lib/extras');

module.exports = {
  name: 'set_rolemanager',
  description: 'Allow a user to manage a specific role. Usage: +set_rolemanager <@user|id> add|remove <@role|id>',
  async execute(message, args) {
    if (!message.guild) return;
    if (!message.member.permissions.has(PermissionFlagsBits.ManageRoles)) {
      const c = buildContainer({ title: 'set_rolemanager', body: 'You need the **Manage Roles** permission.', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const target = message.mentions.members.first() || (args[0] && await message.guild.members.fetch(args[0]).catch(() => null));
    if (!target) {
      const c = buildContainer({ title: 'set_rolemanager', body: 'Mention a user.\n\n`+set_rolemanager @user add|remove @role`', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const mode = (args.find(a => /^(add|remove)$/i.test(a)) || 'add').toLowerCase();
    const role = message.mentions.roles.first()
      || (args.find(a => /^\d{15,22}$/.test(a) && message.guild.roles.cache.has(a)) && message.guild.roles.cache.get(args.find(a => /^\d{15,22}$/.test(a) && message.guild.roles.cache.has(a))));
    if (!role) {
      const c = buildContainer({ title: 'set_rolemanager', body: 'Mention a role or provide a role ID.', guildId: message.guild.id });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    let changed;
    if (mode === 'add') changed = extras.addRoleManager(message.guild.id, target.id, role.id);
    else changed = extras.removeRoleManager(message.guild.id, target.id, role.id);

    const c = buildContainer({
      title: changed ? EMOJIS.vrs_verif + '・Role manager updated' : EMOJIS.vrs_verif + '・No change',
      sectionText: `**User**: <@${target.id}>\n**Role**: <@&${role.id}>`,
      avatarUrl: target.user.displayAvatarURL({ size: 512 }),
      accentColor: changed ? 0x48ff00 : 0xffbc65,
      body: `**Action**: \`${mode}\`\n**Moderator**: <@${message.author.id}>\n**Time**: <t:${Math.floor(Date.now()/1000)}:F>`,
      guildId: message.guild.id,
    });
    return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
  },
};
