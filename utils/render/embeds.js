'use strict';
const { localize } = require('../localize');
const { getCommandName, getConfiguredAccentColor } = require('../../lib/replyContext');
const { formatCommandText } = require('../../lib/v2');
const mediaGalleryStore = require('../../lib/mediaGalleryStore');
const COMPONENTS_V2 = 1 << 15;
const ACCENT_COLOR = 13944790;

const textBlock = (content) => ({ type: 10, content: formatCommandText(content) });
const divider = () => ({ type: 14, spacing: 1, divider: true });
const bullet = (line) => `- ${line}  ⁘`;

function applyCommandGalleries(containerData) {
  const commandName = getCommandName();
  if (!commandName || !Array.isArray(containerData?.components)) return containerData;

  const galleries = [];
  const galleryId = mediaGalleryStore.getCommandGalleryId(commandName);
  if (galleryId) {
    galleries.push(...mediaGalleryStore.mediaGalleryComponents(galleryId).map((gallery) => gallery.toJSON()));
  }

  const customGalleries = mediaGalleryStore.getCustomForCommand(commandName);
  const replacement = customGalleries.find((gallery) => gallery.mode === 'replace');
  if (replacement) galleries.length = 0;
  for (const gallery of customGalleries) {
    galleries.push({
      type: 12,
      items: gallery.urls.slice(0, 10).map((url) => ({ media: { url } })),
    });
  }

  if (galleries.length && containerData.components.length < 9) containerData.components.push(divider());
  for (const gallery of galleries) {
    if (containerData.components.length >= 10) {
      console.warn(`[render] Skipping configured media gallery for /${commandName}: the container reached Discord's component limit.`);
      break;
    }
    containerData.components.push(gallery);
  }
  return containerData;
}

function container({ accentColor, title, lines = [], fields, extraRows = [] } = {}) {
  const parts = [textBlock(`## ${title}`), divider()];
  if (fields && fields.length) {
    fields.forEach((field, i) => {
      if (i > 0) parts.push(divider());
      parts.push(textBlock(bullet(field)));
    });
  } else if (lines.length) {
    parts.push(textBlock(lines.map(bullet).join('\n')));
  }
  for (const row of extraRows) parts.push(divider(), row);
  return applyCommandGalleries({
    type: 17,
    accent_color: getConfiguredAccentColor() ?? accentColor ?? ACCENT_COLOR,
    components: parts,
    spoiler: false,
  });
}

function payloadOf(opts) {
  return { flags: COMPONENTS_V2, components: [container(opts)] };
}

async function card(message, { title, lines, accentColor, ping = true, extraRows } = {}) {
  return message.reply(await localize(message, {
    ...payloadOf({ title, lines, accentColor, extraRows }),
    allowedMentions: { repliedUser: ping },
  }));
}

async function notice(message, lines, { title = 'Notice', ping = true } = {}) {
  return card(message, { title, lines: Array.isArray(lines) ? lines : [lines], ping });
}

async function usageCard(message, { summary, usage, notes = [], ping = true } = {}) {
  const parts = [
    textBlock('## Command'), divider(),
    textBlock(bullet(`__${summary}__`)), divider(),
    textBlock('## Usage'), divider(),
    textBlock([`__\`${usage}\`__`, ...notes].map(bullet).join('\n')),
  ];
  return message.reply(await localize(message, {
    flags: COMPONENTS_V2,
    components: [applyCommandGalleries({
      type: 17,
      accent_color: getConfiguredAccentColor() ?? ACCENT_COLOR,
      components: parts,
      spoiler: false,
    })],
    allowedMentions: { repliedUser: ping },
  }));
}

module.exports = { container, payloadOf, card, notice, usageCard, textBlock, divider, bullet, ACCENT_COLOR, COMPONENTS_V2 };
