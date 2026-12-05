'use strict';

const { MessageFlags } = require('discord.js');
const { buildContainer } = require('../../lib/v2');
const tenor = require('../../lib/tenorGifs');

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
 name: 'kiss',
 description: 'Kisses another user with an anime gif. Usage: kiss <@user|id>',
 async execute(message, args, client) {
 const target = await resolveTarget(message, args, client);
 if (!target) {
 const c = buildContainer({
 title: 'kiss',
 body: 'Please mention someone to kiss.\n\n`+kiss <@user|user_id>`',
 });
 return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 }

 if (target.id === message.author.id) {
 const c = buildContainer({
 title: 'kiss',
 body: `<@${message.author.id}> blows a kiss into the mirror. `,
 });
 return message.reply({
 components: [c],
 flags: [MessageFlags.IsComponentsV2],
 allowedMentions: { users: [message.author.id] },
 });
 }

 const gif = await tenor.getRandom('kiss');
 const c = buildContainer({
 title: 'Kiss',
 body: `<@${message.author.id}> kisses <@${target.id}> `,
 mediaUrl: gif || null,
 });

 return message.reply({
 components: [c],
 flags: [MessageFlags.IsComponentsV2],
 allowedMentions: { users: [message.author.id, target.id] },
 });
 },
};
