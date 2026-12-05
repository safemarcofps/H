'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');

const URL_RE = /^https?:\/\/\S+\.(png|apng|gif|json)(\?\S*)?$/i;

function sendContainer(message, title, body, mediaUrl) {
  const c = buildContainer({ title, body, mediaUrl });
  return message.reply({
    components: [c],
    flags: [MessageFlags.IsComponentsV2],
    allowedMentions: { parse: [] },
  });
}

function editContainer(reply, title, body, mediaUrl) {
  const c = buildContainer({ title, body, mediaUrl });
  return reply.edit({
    components: [c],
    flags: [MessageFlags.IsComponentsV2],
    allowedMentions: { parse: [] },
  }).catch(() => {});
}

module.exports = {
  name: 'addsticker',
  description: 'Adds a sticker to this server. Usage: addsticker <name> <tags> [url] (or attach an image)',
  async execute(message, args) {
    if (!message.guild) {
      return sendContainer(message, 'addsticker', 'This command can only be used in a server.');
    }

    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    const hasPerm = message.member.permissions.has(PermissionFlagsBits.ManageGuildExpressions)
      || message.member.permissions.has(PermissionFlagsBits.ManageEmojisAndStickers);
    if (!isAdminEnv && !hasPerm) {
      return sendContainer(message, 'addsticker', 'You need the **Manage Expressions** permission to use this command.');
    }

    const me = message.guild.members.me;
    const botHasPerm = me.permissions.has(PermissionFlagsBits.ManageGuildExpressions)
      || me.permissions.has(PermissionFlagsBits.ManageEmojisAndStickers);
    if (!botHasPerm) {
      return sendContainer(message, 'addsticker', 'I do not have the **Manage Expressions** permission in this server.');
    }

    const name = (args[0] || '').replace(/[^A-Za-z0-9_ -]/g, '').trim();
    const tags = (args[1] || '').trim();
    const rest = args.slice(2).join(' ').trim();

    if (!name || name.length < 2 || name.length > 30) {
      return sendContainer(message, 'addsticker',
        'Sticker **name** must be **2-30** characters.\n\n`+addsticker <name> <tags> [url|description]`');
    }
    if (!tags || tags.length > 200) {
      return sendContainer(message, 'addsticker',
        'Please provide **tags** (1-200 chars), usually a related emoji name.\n\n`+addsticker <name> <tags> [url|description]`');
    }

    let sourceUrl = null;
    let description;
    const attachment = message.attachments.first();
    if (attachment && attachment.url) {
      sourceUrl = attachment.url;
      if (rest) description = rest.slice(0, 100);
    } else if (rest) {
      const parts = rest.split(/\s+/);
      if (URL_RE.test(parts[0])) {
        sourceUrl = parts.shift();
        const maybeDesc = parts.join(' ').trim();
        if (maybeDesc) description = maybeDesc.slice(0, 100);
      } else {
        description = rest.slice(0, 100);
      }
    }

    if (!sourceUrl) {
      return sendContainer(message, 'addsticker',
        'Please attach an image (PNG / APNG / GIF / Lottie JSON, max **512 KB**, **320×320**) or pass a URL.\n\n`+addsticker <name> <tags> <url>`');
    }

    const working = await sendContainer(
      message,
      'addsticker',
      `Uploading **${name}** to Discord…`,
      sourceUrl
    );

    message.channel.sendTyping().catch(() => {});

    try {
      const created = await message.guild.stickers.create({
        name,
        tags,
        file: sourceUrl,
        description: description || undefined,
        reason: `Sticker added by ${message.author.tag}`,
      });

      try { await require('../../lib/modLogger').log(message.guild, 'addsticker', { moderator: message.author, extra: { Name: `\`${created.name}\``, Tags: `\`${created.tags || tags}\``, ID: `\`${created.id}\`` } }); } catch {}

      return editContainer(
        working,
        EMOJIS.vrs_verif + '・Sticker added',
        `**Name**: \`${created.name}\`\n` +
        `**Tags**: \`${created.tags || tags}\`\n` +
        (created.description ? `**Description**: ${created.description}\n` : '') +
        `**ID**: \`${created.id}\`\n` +
        `**Added by**: <@${message.author.id}>`,
        created.url || sourceUrl
      );
    } catch (e) {
      return editContainer(
        working,
        EMOJIS.vrs_reject + '・addsticker failed',
        `Could not add sticker.\n\nError: \`${e.message}\`\n\nTip: stickers must be **PNG / APNG / Lottie JSON**, **320×320**, and **≤ 512 KB**.`
      );
    }
  },
};
