'use strict';

const {
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, SeparatorSpacingSize,
  SectionBuilder, ThumbnailBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { getGuildId, getCommandName, getConfiguredAccentColor } = require('./replyContext');
const emojiStore = require('./emojiStore');
const commandStyleStore = require('./commandStyleStore');
const mediaGalleryStore = require('./mediaGalleryStore');
const EMOJIS = require('./emojis.json');

const ACCENT_COLOR = 13944790;
const WHITE = ACCENT_COLOR;
const RESPONSE_TEMPLATES = {
  success: {
    title: 'Command Success',
    emoji: EMOJIS.vrs_verif,
    accent: ACCENT_COLOR,
    galleryId: 'response.success',
    body: 'The command was executed successfully.',
  },
  failed: {
    title: 'Command Failed',
    emoji: EMOJIS.vrs_reject,
    accent: ACCENT_COLOR,
    galleryId: 'response.failed',
    body: 'The command could not be completed. Please try again.',
  },
  rules: {
    title: 'Server Rules',
    emoji: EMOJIS.vrs_rules,
    accent: ACCENT_COLOR,
    galleryId: 'response.rules',
    body: 'Please follow the server rules and help keep the community safe.',
  },
  help: {
    title: 'Herox・Help Menu',
    emoji: EMOJIS.custom_heart,
    accent: ACCENT_COLOR,
    galleryId: 'response.help',
    body: 'Use `+help` or `/help` to browse the available commands.',
  },
  ping: {
    title: 'Pong!',
    emoji: EMOJIS.ping,
    accent: ACCENT_COLOR,
    galleryId: 'response.ping',
    body: 'Herox is online.',
  },
  missingPermission: {
    title: 'Missing Permission',
    emoji: EMOJIS.vrs_warning1,
    accent: ACCENT_COLOR,
    galleryId: 'response.missing_permission',
    body: 'You do not have permission to use this command.',
  },
  botCannot: {
    title: 'Herox Cannot Do That',
    emoji: EMOJIS.vrs_warning1,
    accent: ACCENT_COLOR,
    galleryId: 'response.bot_cannot',
    body: 'Herox could not complete that action. Check its permissions and role position.',
  },
};

const originalSetAccentColor = ContainerBuilder.prototype.setAccentColor;
if (!ContainerBuilder.prototype.__heroxAccentPatched) {
  ContainerBuilder.prototype.setAccentColor = function setHeroxAccentColor(color) {
    return originalSetAccentColor.call(this, getConfiguredAccentColor() ?? color);
  };
  Object.defineProperty(ContainerBuilder.prototype, '__heroxAccentPatched', { value: true });
}

const DOTE   = '';
const LMASI  = '';
const HEART  = '';

const COPYRIGHT_TEXT = '';

function withHerox(text) {
  if (!text) return text;
  return String(text).replace(/\u0042akugo/gi, 'Herox');
}

function decorate(text) {
  if (!text) return text;
  const lines = String(text).split('\n');
  let placed = false;
  const out = lines.map((line) => {
    const leadingWs = line.match(/^\s*/)[0];
    const trimmed = line.slice(leadingWs.length);
    if (!trimmed) return line;
    if (trimmed.includes(DOTE) || trimmed.includes(LMASI)) { placed = true; return line; }
    if (trimmed.startsWith('<:') || trimmed.startsWith('<a:')) { placed = true; return line; }
    if (trimmed.startsWith('`')) { placed = true; return line; }
    if (trimmed.startsWith('-#')) return line;
    if (placed) return line;
    placed = true;
    const head = trimmed.match(/^(#{1,6}\s+)(.*)$/);
    if (head) return `${leadingWs}${head[1]}${DOTE} ${head[2]}`;
    if (trimmed.startsWith('> ')) return `${leadingWs}> ${DOTE} ${trimmed.slice(2)}`;
    return `${leadingWs}${DOTE} ${trimmed}`;
  });
  return withHerox(emojiStore.replaceInText(getGuildId(), out.join('\n')));
}

function replaceTemplate(template, original) {
  return template.includes('{{text}}') ? template.replace(/\{\{text\}\}/g, () => original) : template;
}

function applyFontStyle(text, fontStyle) {
  const offsets = {
    bold: [0x1d400, 0x1d41a, 0x1d7ce],
    italic: [0x1d434, 0x1d44e, null],
    monospace: [0x1d670, 0x1d68a, 0x1d7f6],
    doubleStruck: [0x1d538, 0x1d552, null],
  }[fontStyle];
  if (!offsets) return text;

  const doubleStruckExceptions = { C: 0x2102, H: 0x210d, N: 0x2115, P: 0x2119, Q: 0x211a, R: 0x211d, Z: 0x2124 };
  const protectedPattern = /(<[^>\r\n]+>|```[\s\S]*?```|`[^`\r\n]*`|https?:\/\/\S+)/g;
  return text.split(protectedPattern).map((part, index) => {
    if (index % 2) return part;
    return Array.from(part, character => {
      const codePoint = character.codePointAt(0);
      if (codePoint >= 65 && codePoint <= 90) {
        if (fontStyle === 'doubleStruck' && doubleStruckExceptions[character]) {
          return String.fromCodePoint(doubleStruckExceptions[character]);
        }
        return String.fromCodePoint(offsets[0] + codePoint - 65);
      }
      if (codePoint >= 97 && codePoint <= 122) {
        if (fontStyle === 'italic' && character === 'h') return '\u210e';
        return String.fromCodePoint(offsets[1] + codePoint - 97);
      }
      if (offsets[2] && codePoint >= 48 && codePoint <= 57) {
        return String.fromCodePoint(offsets[2] + codePoint - 48);
      }
      return character;
    }).join('');
  }).join('');
}

function applyCommandStyle(text) {
  const commandName = getCommandName();
  if (!commandName) return text;
  const style = commandStyleStore.get(commandName);
  if (typeof text !== 'string') return text;

  const titlePrefix = text.match(/^(\s*#{1,6}\s+)/);
  if (titlePrefix && typeof style.titleTemplate === 'string' && style.titleTemplate) {
    const title = text.slice(titlePrefix[0].length);
    text = `${titlePrefix[0]}${replaceTemplate(style.titleTemplate, title)}`;
  } else if (!titlePrefix && typeof style.bodyTemplate === 'string' && style.bodyTemplate) {
    text = replaceTemplate(style.bodyTemplate, text);
  }

  for (const replacement of style.replacements || []) {
    if (replacement.find) text = text.split(replacement.find).join(replacement.replace);
  }
  return applyFontStyle(text, style.fontStyle);
}

function formatCommandText(text) {
  if (typeof text !== 'string') return text;
  return applyCommandStyle(withHerox(emojiStore.replaceInText(getGuildId(), text)));
}

function applyCommandGalleries(containerData) {
  const commandName = getCommandName();
  if (!commandName || !Array.isArray(containerData?.components)) return containerData;
  const galleries = mediaGalleryStore.getCustomForCommand(commandName);
  const replacement = galleries.find(gallery => gallery.mode === 'replace');
  if (replacement) {
    containerData.components = containerData.components.filter(component => component?.type !== 12);
    if (containerData.components.length < 10) {
      containerData.components.push({
        type: 12,
        items: replacement.urls.slice(0, 10).map(url => ({ media: { url } })),
      });
    } else {
      console.warn(`[v2] Skipping replacement media gallery "${replacement.label}" for /${commandName}: the container reached Discord's component limit.`);
    }
  }
  for (const gallery of galleries) {
    if (gallery === replacement) continue;
    if (containerData.components.length < 10) {
      containerData.components.push({
        type: 12,
        items: gallery.urls.slice(0, 10).map(url => ({ media: { url } })),
      });
    } else {
      console.warn(`[v2] Skipping configured media gallery "${gallery.label}" for /${commandName}: the container reached Discord's component limit.`);
    }
  }
  return containerData;
}

function addCopyrightFooter(container) {
  return container;
}

function _parseSpacing(sep) {
  if (!sep) return SeparatorSpacingSize.Small;
  const v = String(sep).toLowerCase();
  if (v === 'large' || v === 'big' || v === 'l') return SeparatorSpacingSize.Large;
  return SeparatorSpacingSize.Small;
}

function formatContainerLines(text) {
  return String(text)
    .split(/\r?\n/)
    .filter(line => line.trim())
    .map(line => `- ${line}  ⁘`)
    .join('\n');
}

function buildContainer({ title, body, mediaUrl, mediaGalleryId, avatarUrl, sectionText, accentColor, linkButtons, guildId, separatorSize, separatorDivider, includeFooter = true }) {
  let color = accentColor;
  guildId = guildId || getGuildId();
  if (color == null && guildId) {
    color = getConfiguredAccentColor(guildId);
  }
  const container = new ContainerBuilder().setAccentColor(color ?? WHITE);
  const sepSpacing = _parseSpacing(separatorSize);
  const sepDivider = separatorDivider === undefined ? true : !!separatorDivider;

  if (title) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${title}`));
    container.addSeparatorComponents(new SeparatorBuilder().setDivider(sepDivider).setSpacing(sepSpacing));
  }

  if (sectionText && avatarUrl) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(formatContainerLines(sectionText)))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatarUrl))
    );
    container.addSeparatorComponents(new SeparatorBuilder().setDivider(sepDivider).setSpacing(sepSpacing));
  }

  if (body && body.trim().length > 0) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(formatContainerLines(body)));
  }

  const galleryId = mediaGalleryId || mediaGalleryStore.getCommandGalleryId(getCommandName());
  const galleries = galleryId
    ? mediaGalleryStore.mediaGalleryComponents(galleryId, mediaUrl ? [mediaUrl] : [])
    : mediaUrl ? [new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(mediaUrl))] : [];
  if (galleries.length) {
    container.addSeparatorComponents(new SeparatorBuilder().setDivider(sepDivider).setSpacing(sepSpacing));
    container.addMediaGalleryComponents(...galleries);
  }

  if (Array.isArray(linkButtons) && linkButtons.length) {
    container.addSeparatorComponents(new SeparatorBuilder().setDivider(sepDivider).setSpacing(sepSpacing));
    const row = new ActionRowBuilder();
    for (const btn of linkButtons.slice(0, 5)) {
      if (!btn || !btn.url || !btn.label) continue;
      row.addComponents(
        new ButtonBuilder()
          .setStyle(ButtonStyle.Link)
          .setLabel(String(btn.label).slice(0, 80))
          .setURL(btn.url)
      );
    }
    if (row.components.length) container.addActionRowComponents(row);
  }

  if (includeFooter) addCopyrightFooter(container);
  return container;
}

function buildResponseContainer(type, { title, body, accentColor, galleryId, includeGallery = true, includeFooter = false } = {}) {
  const template = RESPONSE_TEMPLATES[type];
  if (!template) throw new TypeError(`Unknown response container type: ${type}`);

  const container = new ContainerBuilder()
    .setAccentColor(accentColor ?? template.accent)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${template.emoji}・${title || template.title}`))
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));

  if (includeGallery) {
    const galleries = mediaGalleryStore.mediaGalleryComponents(galleryId || template.galleryId);
    if (galleries.length) {
      container.addMediaGalleryComponents(...galleries);
      container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
    }
  }

  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(formatContainerLines(body ?? template.body)));
  if (includeFooter) {
    container.addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small));
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent('-# Herox'));
  }
  return container;
}

function buildCustomContainer(code, guildId, defaultAccent) {
  const {
    ContainerBuilder: CB, TextDisplayBuilder: TDB,
    SeparatorBuilder: SB, SeparatorSpacingSize: SSS,
    SectionBuilder: SecB, ThumbnailBuilder: TB,
    MediaGalleryBuilder: MGB, MediaGalleryItemBuilder: MGIB,
    ActionRowBuilder: ARB, ButtonBuilder: BB, ButtonStyle: BS,
    StringSelectMenuBuilder: SSMB, StringSelectMenuOptionBuilder: SSMOB,
  } = require('discord.js');

  let accentColor = defaultAccent;
  if (accentColor == null && guildId) {
    try {
      const extras = require('./extras');
      accentColor = extras.getTheme(guildId);
    } catch {}
  }
  if (accentColor == null) accentColor = WHITE;

  const trimmed = String(code || '').trim();

  const isBuilderCode = trimmed && (
    /\bnew\s+ContainerBuilder\s*\(/.test(trimmed) ||
    /\bContainerBuilder\s*\(\s*\)/.test(trimmed) ||
    /\bcontainer\s*\./.test(trimmed) ||
    /\.add(?:TextDisplay|Section|Separator|MediaGallery|ActionRow)Components\b/.test(trimmed) ||
    /\.setAccentColor\s*\(/.test(trimmed)
  );

  if (isBuilderCode) {
    try {

      const container = new CB().setAccentColor(accentColor);

      const body = `"use strict";
${code}
if (typeof component !== 'undefined' && component) return component;
if (typeof builder !== 'undefined' && builder) return builder;
if (typeof panel !== 'undefined' && panel) return panel;
if (typeof embed !== 'undefined' && embed) return embed;
if (typeof msg !== 'undefined' && msg) return msg;
return container;`;

      const fn = new Function(
        'ContainerBuilder', 'TextDisplayBuilder', 'SeparatorBuilder', 'SeparatorSpacingSize',
        'SectionBuilder', 'ThumbnailBuilder', 'MediaGalleryBuilder', 'MediaGalleryItemBuilder',
        'ActionRowBuilder', 'ButtonBuilder', 'ButtonStyle',
        'StringSelectMenuBuilder', 'StringSelectMenuOptionBuilder',
        'container',
        body
      );
      const result = fn(
        CB, TDB, SB, SSS,
        SecB, TB, MGB, MGIB,
        ARB, BB, BS,
        SSMB, SSMOB,
        container
      );

      if (!result || typeof result.addTextDisplayComponents !== 'function') {
        return { ok: false, error: 'Code did not produce a ContainerBuilder instance.' };
      }

      try {
        const dataAccent = result.data && (result.data.accent_color ?? result.data.accentColor);
        if (dataAccent == null) result.setAccentColor(accentColor);
      } catch {}

      addCopyrightFooter(result);
      return { ok: true, container: result };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  }

  try {
    const container = buildContainer({
      body: trimmed || ' ',
      accentColor,
      guildId,
    });
    return { ok: true, container };
  } catch (e) {
    return { ok: false, error: e && e.message ? e.message : String(e) };
  }
}

module.exports = {
  buildContainer,
  buildResponseContainer,
  buildCustomContainer,
  addCopyrightFooter,
  decorate,
  withHerox,
  formatCommandText,
  WHITE,
  ACCENT_COLOR,
  COPYRIGHT_TEXT,
  DOTE,
  LMASI,
  HEART,
};

if (!TextDisplayBuilder.__heroxPatched) {
  const origSetContent = TextDisplayBuilder.prototype.setContent;
  TextDisplayBuilder.prototype.setContent = function patchedSetContent(content) {
    if (typeof content !== 'string') return origSetContent.call(this, content);
    const trimmed = content.trimStart();
    const decorated = trimmed.startsWith('-#') ? withHerox(content) : decorate(content);
    const styled = applyCommandStyle(decorated);
    return origSetContent.call(this, emojiStore.replaceInText(getGuildId(), styled));
  };
  Object.defineProperty(TextDisplayBuilder, '__heroxPatched', { value: true });
}

if (!ContainerBuilder.__heroxGalleryPatched) {
  const originalToJSON = ContainerBuilder.prototype.toJSON;
  ContainerBuilder.prototype.toJSON = function toJSONWithCommandGallery(...args) {
    return applyCommandGalleries(originalToJSON.apply(this, args));
  };
  Object.defineProperty(ContainerBuilder, '__heroxGalleryPatched', { value: true });
}
