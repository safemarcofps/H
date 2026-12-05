'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags } = require('discord.js');
const { buildResponseContainer } = require('../../lib/v2');

const RULES = `
${EMOJIS.arrow}・**Respect the Community:**
__Be kind and respectful. Any form of hate speech, bullying, or discrimination will result in immediate action.__
${EMOJIS.arrow}・**Think Before You Send:**
__Avoid spam, unnecessary pings, or low-effort messages that clutter the chat.__
${EMOJIS.arrow}・**Keep It Clean:**
__No NSFW, graphic, or disturbing content. This is a safe space for everyone.__
${EMOJIS.arrow}・**Use Channels Properly:**
__Each channel has a purpose—respect it and keep discussions relevant.__
${EMOJIS.arrow}・**No Self-Promotion:**
__Sharing links, ads, or promotions requires staff approval.__
${EMOJIS.arrow}・**Protect Your Identity:**
__Never share personal or sensitive information (yours or others).__
${EMOJIS.arrow}・**No Toxicity or Drama:**
__Arguments, provoking others, or creating drama is not allowed.__
${EMOJIS.arrow}・**Respect Moderation:**
__Staff decisions are made to protect the community. Cooperate and stay respectful.__
${EMOJIS.arrow}・**No Impersonation or Fake Identity:**
__Be yourself. Pretending to be someone else is not allowed.__
${EMOJIS.arrow}・**Fair Play Only:**
__No scams, exploits, or malicious behavior of any kind.__
${EMOJIS.arrow}・**Consequences:**
__Breaking rules may lead to warnings, mutes, or permanent bans.__
${EMOJIS.arrow}・**Enjoy Your Stay:**
__Be positive, meet people, and help build a great community__ ${EMOJIS.star}`;

module.exports = {
  name: 'serverrules',
  description: 'Display server rules',
  async execute(message) {
    const container = buildResponseContainer('rules', {
      title: `${EMOJIS.custom_heart} __${message.guild.name}・Server Rules__`,
      body: `${RULES.trim()}\n\n-# ${EMOJIS.vrs_rules}・We follow the [Discord Terms of Service](https://discord.com/terms) and [Community Guidelines](https://discord.com/guidelines).`,
      galleryId: 'serverrules.panel',
    });

    return message.channel.send({
      components: [container],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    });
  },
};
