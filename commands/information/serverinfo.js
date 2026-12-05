'use strict';
const EMOJIS = require('../../lib/emojis.json');
const {
 ContainerBuilder, TextDisplayBuilder, SectionBuilder, ThumbnailBuilder,
 SeparatorBuilder, SeparatorSpacingSize, MessageFlags, ChannelType,
} = require('discord.js');

const ACCENT = 0xffbc65;
const mediaGalleryStore = require('../../lib/mediaGalleryStore');

function fmt(d) { return `<t:${Math.floor(d / 1000)}:F>`; }

module.exports = {
 name: 'serverinfo',
 description: 'Detailed server info (Components V2)',
 async execute(message) {
 const g = message.guild;
 await g.members.fetch().catch(() => {});
 const members = g.members.cache;
 const humans = members.filter(m => !m.user.bot).size;
 const bots = members.filter(m => m.user.bot).size;
 const online = members.filter(m => m.presence && m.presence.status !== 'offline').size;
 const channels = g.channels.cache;
 const cats = channels.filter(c => c.type === ChannelType.GuildCategory).size;
 const text = channels.filter(c => c.type === ChannelType.GuildText).size;
 const voice = channels.filter(c => c.type === ChannelType.GuildVoice || c.type === ChannelType.GuildStageVoice).size;
 const emojis = g.emojis.cache;
 const animated = emojis.filter(e => e.animated).size;
 const owner = await g.fetchOwner().catch(() => null);

 const iconUrl = g.iconURL({ size: 256, extension: 'png' }) || g.client.user.displayAvatarURL();
 const bannerUrl = g.bannerURL({ size: 1024, extension: 'png' });
 const verification = String(g.verificationLevel || 'None').replace(/^./, char => char.toUpperCase());

 const container = new ContainerBuilder()
 .setAccentColor(ACCENT)
 .addSectionComponents(
 new SectionBuilder()
 .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${g.name}`))
 .setThumbnailAccessory(new ThumbnailBuilder().setURL(iconUrl))
 )
 .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
 .addTextDisplayComponents(
 new TextDisplayBuilder().setContent(
 [
 `${EMOJIS.vrs_crown}・**Owner**\n${owner ? `<@${owner.id}>` : 'Unknown'}`,
 `${EMOJIS.star}・**Server ID**\n\`${g.id}\``,
 `${EMOJIS.star}・**Created**\n${fmt(g.createdTimestamp)}`,
 `${EMOJIS.mem}・**Members**\n**Total** : ${members.size}`,
 `${EMOJIS.custom_heart}・**Roles**\n${g.roles.cache.size}`,
 `${EMOJIS.vrs_security}・**Verification**\n**Level**\n${verification}`,
 ].join('\n')
 ),
 )
 .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
 .addTextDisplayComponents(
 new TextDisplayBuilder().setContent(
 [
 `${EMOJIS.star}・**Channels**\n**Text** : ${text}\n**Voice** : ${voice}\n**Categories** : ${cats}`,
 ].join('\n')
 ),
 )
 .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
 .addTextDisplayComponents(
 new TextDisplayBuilder().setContent(
 [
 `${EMOJIS.vrs_joy}・**Emojis**\n**Total** : ${emojis.size}\n**Animated** : ${animated}`,
 ].join('\n')
 ),
 )
 .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
 .addTextDisplayComponents(
 new TextDisplayBuilder().setContent(
 [
 `${EMOJIS.vrs_wingboost}・**Boosts**\n**Level** : ${g.premiumTier}\n**Boosts** : ${g.premiumSubscriptionCount || 0}`,
 ].join('\n')
 ),
 )
 ;

 const bannerGallery = mediaGalleryStore.mediaGalleryComponents('serverinfo.banner', bannerUrl ? [bannerUrl] : []);
 if (bannerGallery.length) {
	 container
		 .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
		 .addMediaGalleryComponents(...bannerGallery);
 }

 container
	 .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
	 .addTextDisplayComponents(new TextDisplayBuilder().setContent(
		 `-# Requested by ${message.author}・Today at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
	 ));

 return message.channel.send({
 components: [container],
 flags: [MessageFlags.IsComponentsV2],
 allowedMentions: { parse: [] },
 });
 },
};
