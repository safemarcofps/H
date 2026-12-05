'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize, MessageFlags } = require('discord.js');
const mediaGalleryStore = require('../../lib/mediaGalleryStore');

module.exports = {
 name: 'serveravatar',
 description: 'Show the server icon',
 async execute(message) {
 const url = message.guild.iconURL({ size: 1024, extension: 'png' });
 const galleries = mediaGalleryStore.mediaGalleryComponents('serveravatar.image', url ? [url] : []);
 if (!url && !galleries.length) return message.reply(EMOJIS.cross_mark + ' This server has no icon.');
 const c = new ContainerBuilder()
 .setAccentColor(0xffbc65)
 .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${message.guild.name} · Server Avatar`))
 .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
 .addMediaGalleryComponents(...galleries);
 return message.channel.send({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 },
};
