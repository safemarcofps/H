'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags } = require('discord.js');
const { buildResponseContainer } = require('../../lib/v2');

const RULES = `
${EMOJIS.arrow}・__Room dyalek t9d trejecte ay wa7d kif ma kan.__
${EMOJIS.arrow}・__Room dyalk public mamno3 toxicité ila la kant locked ola smytha (name+18).__
${EMOJIS.arrow}・__Room dyalk public mamno3 soundpad ila la kant smitha (soundpad).__
${EMOJIS.arrow}・__Room dyalk locked (ur room, ur rules).__
${EMOJIS.arrow}・__Room dyalk mamno3 tsamiha 3la chi membre ola staff ola role ola lounge no provocation.__
${EMOJIS.arrow}・__Mamno3 tabuse powers dyalk 3la chi wa7d move/mute disrespect rules report f ticket awla dir ticket bchi clip.__
${EMOJIS.arrow}・__Ay wa7d ga3ma respecta rules ghadi ya5ed First Warn / 2nd last warn / 3rd jail 3 days / 4th ban.__
${EMOJIS.arrow}・__Memno3 tag spam ola mass ping f rooms, khass tkoun 3andak reason.__
${EMOJIS.arrow}・__No voice changer excessive kaydir disturbance f room.__
${EMOJIS.arrow}・__Memno3 nsawro wa7d f voice/stream bla idn dyalo.__
${EMOJIS.arrow}・__Respect privacy dial room members, la t5arej ma kayn f room (no leaking).__

${EMOJIS.star}・__Have questions or issues? Our team is always on to help you!__
${EMOJIS.star}・__Questions, problems, or requests? Open a ticket now!__
`;

module.exports = {
  name: 'onetaprules',
  description: 'Display One Tap server rules',
  async execute(message) {
    const container = buildResponseContainer('rules', {
      title: `${EMOJIS.custom_heart} __${message.guild.name}・One Tap Rules__`,
      body: `${RULES.trim()}\n\n-# ${EMOJIS.vrs_rules}・These rules help keep the community safe and respectful. ${EMOJIS.custom_heart}`,
      galleryId: 'onetaprules.panel',
    });

    return message.channel.send({
      components: [container],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
