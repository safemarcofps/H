'use strict';
const EMOJIS = require('../../lib/emojis.json');
const { ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize, MessageFlags } = require('discord.js');
const mediaGalleryStore = require('../../lib/mediaGalleryStore');

module.exports = {
 name: 'serverbanner',
 description: 'Show the server banner',
 async execute(message) {
 const url = message.guild.bannerURL({ size: 2048, extension: 'png' });
 const galleries = mediaGalleryStore.mediaGalleryComponents('serverbanner.image', url ? [url] : []);
 if (!url && !galleries.length) return message.reply(EMOJIS.cross_mark + ' This server has no banner.');
 const c = new ContainerBuilder()
 .setAccentColor(0xffbc65)
 .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${message.guild.name} · Server Banner`))
 .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
 .addMediaGalleryComponents(...galleries);
 return message.channel.send({ components: [c], flags: [MessageFlags.IsComponentsV2] });
 },
};
