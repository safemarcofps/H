'use strict';

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');

const MAX_BODY_LENGTH = 1800;
const MEMBER_PAGE_SIZE = 1000;

async function fetchAllMembers(guild) {
 const members = [];
 let after;

 while (true) {
  const page = await guild.members.list({
   limit: MEMBER_PAGE_SIZE,
   ...(after ? { after } : {}),
  });
  members.push(...page.values());

  if (page.size < MEMBER_PAGE_SIZE) break;
  after = page.last().id;
 }

 return members;
}

function chunkLines(lines) {
 const chunks = [];
 let current = '';
 for (const line of lines) {
  if (current && `${current}\n${line}`.length > MAX_BODY_LENGTH) {
   chunks.push(current);
   current = line;
  } else {
   current = current ? `${current}\n${line}` : line;
  }
 }
 if (current) chunks.push(current);
 return chunks;
}

module.exports = {
 name: 'admins',
 description: 'Shows all server members with Administrator permission.',
 async execute(message) {
  if (!message.guild) {
   const c = buildContainer({ title: 'admins', body: 'This command can only be used in a server.' });
   return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
  }

  let members;
  try {
   members = await fetchAllMembers(message.guild);
  } catch (error) {
   console.error('[admins] failed to fetch server members:', error);
   const c = buildContainer({
    title: 'admins',
    body: 'Could not fetch the server member list. Check that **Server Members Intent** is enabled in the Discord Developer Portal under **Bot → Privileged Gateway Intents**, then restart the bot.',
   });
   return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
  }

  const admins = members
   .filter(member => member.permissions.has(PermissionFlagsBits.Administrator))
   .sort((a, b) => a.user.username.localeCompare(b.user.username));

  if (!admins.length) {
   const c = buildContainer({ title: `${message.guild.name} · Admins`, body: 'No members have Administrator permission.' });
   return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
  }

  const chunks = chunkLines(admins.map(member => `<@${member.id}>・\`${member.id}\``));
  const first = buildContainer({
   title: `${message.guild.name}・${admins.length} admins`,
   body: chunks[0],
  });
  await message.reply({
   components: [first],
   flags: [MessageFlags.IsComponentsV2],
   allowedMentions: { parse: [] },
  });

  for (let i = 1; i < chunks.length; i++) {
   const next = buildContainer({ body: chunks[i] });
   await message.channel.send({
    components: [next],
    flags: [MessageFlags.IsComponentsV2],
    allowedMentions: { parse: [] },
   });
  }
 },
};
