'use strict';

const {
  MessageFlags,
  ContainerBuilder,
  TextDisplayBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
} = require('discord.js');
const { addCopyrightFooter, decorate } = require('../../lib/v2');
const extras = require('../../lib/extras');
const db = require('../../lib/db');

const ACCENT_GREEN = 0x2ecc71;
const ACCENT_WHITE = 0xffbc65;

function loadVerifyData(gid) {
  const raw = db.getData();
  return (raw.verifications && raw.verifications[gid]) || {};
}

function toTimestamp(date) {
  if (date == null) return 0;
  if (date instanceof Date) return date.getTime();
  if (typeof date === 'number' && Number.isFinite(date)) return date;
  if (typeof date === 'string' && date.trim()) {
    const parsed = Number(date);
    if (Number.isFinite(parsed)) return parsed;
    const d = new Date(date);
    if (!Number.isNaN(d.getTime())) return d.getTime();
  }
  return 0;
}

function relTime(date) {
  const now = Date.now();
  const ts = toTimestamp(date);
  const diff = Math.max(0, Math.floor((now - ts) / 1000));
  if (diff < 60) return `${diff}s ago`;
  const m = Math.floor(diff / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo} month${mo === 1 ? '' : 's'} ago`;
  const y = Math.floor(d / 365);
  return `${y} year${y === 1 ? '' : 's'} ago`;
}

function daysSince(date) {
  const ts = toTimestamp(date);
  return Math.max(0, Math.floor((Date.now() - ts) / 86400000));
}

async function resolveTarget(message, args, client) {
  const mentioned = message.mentions.users.first();
  if (mentioned) return mentioned;
  const idMatch = (args[0] || '').match(/\d{15,22}/);
  if (idMatch) {
    try { return await client.users.fetch(idMatch[0]); } catch { return null; }
  }
  return null;
}

function buildJoinCard({ user, member, verify, guildName, accent }) {
  const username = user.globalName || user.username || user.tag;
  const tag = user.username || user.tag;
  const avatarUrl = user.displayAvatarURL({ size: 512, extension: 'png' });
  const createdAt = toTimestamp(user.createdAt);
  const accountAgeDays = daysSince(createdAt);
  const joinedAt = member && member.joinedAt ? toTimestamp(member.joinedAt) : null;

  const c = new ContainerBuilder().setAccentColor(accent ?? ACCENT_GREEN);

  c.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(`# ${username}・Member Joined`)
  );
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
  );

  const top = [
    `**User:** <@${user.id}>`,
    `**ID:** \`${user.id}\``,
  ].join('\n');
  c.addSectionComponents(
    new SectionBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(top))
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatarUrl))
  );

  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
  );

  const mid = [
    `**Created:** <t:${Math.floor(createdAt / 1000)}:F>`,
    `**Age:** \`${accountAgeDays}\` days`,
    `**Joined:** ${joinedAt ? `<t:${Math.floor(joinedAt / 1000)}:F>` : '_not in this server_'}`,
  ].join('\n');
  c.addTextDisplayComponents(new TextDisplayBuilder().setContent(mid));
  
  c.addSeparatorComponents(
    new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
  );

  const ageNote = accountAgeDays >= 30
    ? `**Account is older than 30 days**`
    : `**Account is younger than 30 days** ( \`${accountAgeDays}\` days )`;
  c.addTextDisplayComponents(new TextDisplayBuilder().setContent(ageNote));

  addCopyrightFooter(c);
  return c;
}

module.exports = {
  name: 'jointracker',
  description:
    'Show full join information for a user (creation date, age, join date, who verified them and when). Usage: +jointracker <@user|id>',
  async execute(message, args, client) {
    if (!message.guild) return;

    const target = await resolveTarget(message, args, client);

    if (!target) {

      const top = extras.getTopVoice(message.guild.id, 10);
      const body = top.length
        ? top.map((t, i) => `**#${i + 1}** <@${t.uid}> · \`${t.sessions}\` sessions`).join('\n')
        : '_No data tracked yet. Use_ `+jointracker @user` _for a full join card._';
      const c = new ContainerBuilder()
        .setAccentColor(ACCENT_GREEN)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`# JoinTracker`))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(decorate(body)));
      addCopyrightFooter(c);
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    const member = await message.guild.members.fetch(target.id).catch(() => null);
    const verify = loadVerifyData(message.guild.id)[target.id] || null;

    const card = buildJoinCard({
      user: target,
      member,
      verify,
      guildName: message.guild.name,
    });

    return message.reply({
      components: [card],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },

  buildJoinCard,
  ACCENT_GREEN,
  ACCENT_WHITE,
};
