'use strict';
const EMOJIS = require('../../lib/emojis.json');

const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { buildContainer } = require('../../lib/v2');

// ----- Patterns ---------------------------------------------------------------
// Custom Discord emoji: <:name:id> or <a:name:id>
const CUSTOM_EMOJI_RE = /<(a)?:(\w{2,32}):(\d{15,22})>/;
const CUSTOM_EMOJI_GLOBAL_RE = /<(a)?:(\w{2,32}):(\d{15,22})>/g;
// Plain numeric snowflake (just an emoji ID without wrapper)
const ID_ONLY_RE = /^(\d{15,22})$/;
// HTTP(S) URL
const URL_RE = /^https?:\/\/\S+$/i;
// Unicode emoji detection (covers full emoji set incl. flags, ZWJ sequences,
// skin-tone modifiers, variation selectors, regional indicators)
const UNICODE_EMOJI_RE = /(?:\p{Extended_Pictographic}(?:\u200d\p{Extended_Pictographic})*(?:\ufe0f)?(?:\p{Emoji_Modifier})?|\p{Regional_Indicator}{2})/gu;

// ----- Helpers ---------------------------------------------------------------
function emojiUrlFromParts({ animated, id }) {
  const ext = animated ? 'gif' : 'png';
  return `https://cdn.discordapp.com/emojis/${id}.${ext}?quality=lossless&size=256`;
}

function isAnimatedSource(url, attachment) {
  if (!url) return false;
  if (/\.gif(\?|$)/i.test(url)) return true;
  if (/cdn\.discordapp\.com\/emojis\/\d+\.gif/i.test(url)) return true;
  if (attachment && attachment.contentType && /image\/gif/i.test(attachment.contentType)) return true;
  return false;
}

// Convert a Unicode emoji to its Twemoji CDN PNG URL (full coverage incl. flags,
// ZWJ sequences and skin-tone modifiers).
function unicodeEmojiToTwemojiUrl(emojiStr) {
  const cps = [];
  for (const ch of emojiStr) {
    const cp = ch.codePointAt(0);
    // Twemoji drops the variation selector U+FE0F unless the codepoint requires it
    if (cp === 0xfe0f) continue;
    cps.push(cp.toString(16));
  }
  if (!cps.length) return null;
  const code = cps.join('-');
  // jsdelivr mirror of twemoji 14 — reliable PNG (72x72)
  return `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/${code}.png`;
}

// Make a name candidate from a Unicode emoji ("fire" -> "u_1f525")
function safeNameFromUnicode(emojiStr, fallback) {
  const cps = [];
  for (const ch of emojiStr) {
    const cp = ch.codePointAt(0);
    if (cp === 0xfe0f) continue;
    cps.push(cp.toString(16));
  }
  const base = cps.length ? `u_${cps.join('_')}` : fallback;
  return sanitizeName(base);
}

function sanitizeName(raw) {
  let n = String(raw || '').replace(/[^A-Za-z0-9_]/g, '');
  if (!n) return '';
  if (n.length < 2) n = (n + '_emoji').slice(0, 32);
  if (n.length > 32) n = n.slice(0, 32);
  return n;
}

async function fetchAsDataUri(url, expectAnimated) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`download failed (HTTP ${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  const ctype = (res.headers.get('content-type') || '').toLowerCase();
  let mime = ctype.split(';')[0].trim();
  if (!mime || !/^image\//.test(mime)) {
    // Sniff by magic bytes
    if (buf.length >= 4) {
      const b = buf;
      if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) mime = 'image/gif';
      else if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) mime = 'image/png';
      else if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) mime = 'image/jpeg';
      else if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) mime = 'image/webp';
      else mime = expectAnimated ? 'image/gif' : 'image/png';
    } else {
      mime = expectAnimated ? 'image/gif' : 'image/png';
    }
  }
  // Discord rejects webp/jpeg for emojis in some cases — leave as-is, the API
  // will convert/accept what it can. Hard size check (256 KB).
  if (buf.byteLength > 256 * 1024) {
    throw new Error(`source too large: ${(buf.byteLength / 1024).toFixed(1)} KB (max 256 KB)`);
  }
  return { dataUri: `data:${mime};base64,${buf.toString('base64')}`, mime, size: buf.byteLength };
}

// Resolve a single token (one of: <:n:id>, <a:n:id>, raw id, URL, unicode emoji)
// into { sourceUrl, animated, nameHint }
async function resolveToken(token) {
  if (!token) return null;
  const custom = token.match(CUSTOM_EMOJI_RE);
  if (custom) {
    const animated = !!custom[1];
    return {
      sourceUrl: emojiUrlFromParts({ animated, id: custom[3] }),
      animated,
      nameHint: custom[2],
    };
  }
  if (ID_ONLY_RE.test(token)) {
    // Try animated first (HEAD), fall back to png
    const id = token;
    const gifUrl = `https://cdn.discordapp.com/emojis/${id}.gif?quality=lossless&size=256`;
    try {
      const r = await fetch(gifUrl, { method: 'HEAD' });
      if (r.ok) return { sourceUrl: gifUrl, animated: true, nameHint: `emoji_${id.slice(-6)}` };
    } catch {}
    return {
      sourceUrl: `https://cdn.discordapp.com/emojis/${id}.png?quality=lossless&size=256`,
      animated: false,
      nameHint: `emoji_${id.slice(-6)}`,
    };
  }
  if (URL_RE.test(token)) {
    return { sourceUrl: token, animated: isAnimatedSource(token, null), nameHint: null };
  }
  // Unicode emoji?
  const uni = token.match(UNICODE_EMOJI_RE);
  if (uni && uni[0]) {
    const url = unicodeEmojiToTwemojiUrl(uni[0]);
    if (url) return { sourceUrl: url, animated: false, nameHint: safeNameFromUnicode(uni[0], 'emoji') };
  }
  return null;
}

async function createOne({ guild, author, sourceUrl, animated, name }) {
  let payloadAttachment = sourceUrl;
  // Always fetch as data URI for animated (Discord requires binary for GIFs)
  // and also fetch when source is Twemoji / non-Discord host to dodge hotlink issues.
  const needsFetch = animated || !/cdn\.discordapp\.com\/emojis\//.test(sourceUrl);
  if (needsFetch) {
    const { dataUri } = await fetchAsDataUri(sourceUrl, animated);
    payloadAttachment = dataUri;
  }
  return guild.emojis.create({
    attachment: payloadAttachment,
    name,
    reason: `Emoji added by ${author.tag}`,
  });
}

module.exports = {
  name: 'addemoji',
  description: 'Adds custom emojis (static, animated, Unicode, IDs, URLs, attachments). Usage: +addemoji <name> <url|emoji|id|unicode|attachment>  OR  +addemoji <emoji1> <emoji2> ... (batch)',
  async execute(message, args) {
    if (!message.guild) {
      const c = buildContainer({ title: 'addemoji', body: 'This command can only be used in a server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const isAdminEnv = process.env.ADMIN_ID && message.author.id === process.env.ADMIN_ID;
    if (!isAdminEnv && !message.member.permissions.has(PermissionFlagsBits.ManageGuildExpressions)
      && !message.member.permissions.has(PermissionFlagsBits.ManageEmojisAndStickers)) {
      const c = buildContainer({ title: 'addemoji', body: 'You need the **Manage Expressions** permission to use this command.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    const me = message.guild.members.me;
    if (!me.permissions.has(PermissionFlagsBits.ManageGuildExpressions)
      && !me.permissions.has(PermissionFlagsBits.ManageEmojisAndStickers)) {
      const c = buildContainer({ title: 'addemoji', body: 'I do not have the **Manage Expressions** permission in this server.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    const raw = args.join(' ').trim();
    const attachment = message.attachments.first();

    // ---------- Batch mode -----------------------------------------------------
    // Triggered when message contains >=2 custom emojis, OR >=2 unicode emojis,
    // OR several IDs/URLs separated by whitespace and no explicit "name" arg makes sense.
    const customMatches = [...raw.matchAll(CUSTOM_EMOJI_GLOBAL_RE)];
    const unicodeMatches = raw.match(UNICODE_EMOJI_RE) || [];
    const idTokens = args.filter(a => ID_ONLY_RE.test(a));
    const urlTokens = args.filter(a => URL_RE.test(a));

    const totalBatchCandidates = customMatches.length + unicodeMatches.length + idTokens.length + urlTokens.length;
    const isBatch = totalBatchCandidates >= 2 && !attachment;

    if (isBatch) {
      const tokens = [];
      for (const m of customMatches) tokens.push(m[0]);
      for (const u of unicodeMatches) tokens.push(u);
      for (const id of idTokens) tokens.push(id);
      for (const u of urlTokens) tokens.push(u);

      const results = [];
      const usedNames = new Set(message.guild.emojis.cache.map(e => e.name));
      for (const tok of tokens) {
        try {
          const r = await resolveToken(tok);
          if (!r) { results.push(`${EMOJIS.cross} \`${tok.slice(0, 40)}\` — unrecognized`); continue; }
          let name = sanitizeName(r.nameHint || `emoji_${Date.now().toString(36).slice(-5)}`);
          // Avoid collision
          let unique = name; let i = 2;
          while (usedNames.has(unique)) { unique = (name + '_' + i).slice(0, 32); i++; }
          usedNames.add(unique);
          const created = await createOne({
            guild: message.guild, author: message.author,
            sourceUrl: r.sourceUrl, animated: r.animated, name: unique,
          });
          results.push(`${EMOJIS.check} ${created.toString()} \`:${created.name}:\``);
        } catch (e) {
          results.push(`${EMOJIS.cross} \`${tok.slice(0, 40)}\` — ${e.message}`);
        }
      }
      const okCount = results.filter(r => r.startsWith(EMOJIS.check)).length;
      const c = buildContainer({
        title: `addemoji — batch (${okCount}/${tokens.length})`,
        body: results.join('\n').slice(0, 3900),
      });
      try {
        await require('../../lib/modLogger').log(message.guild, 'addemoji', {
          moderator: message.author,
          extra: { Mode: '`batch`', Added: `\`${okCount}/${tokens.length}\`` },
        });
      } catch {}
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    }

    // ---------- Single mode ----------------------------------------------------
    // Parse: <name> <source> | <source-only-with-derivable-name> | attachment-only
    let name = (args[0] || '').replace(/[^A-Za-z0-9_]/g, '');
    const second = args.slice(1).join(' ').trim();

    let sourceUrl = null;
    let animated = false;
    let nameHint = null;

    // If args[0] is itself a source (custom emoji / unicode / id / url), use it
    const firstAsSource = args[0] ? await resolveToken(args[0]) : null;
    const secondAsSource = second ? await resolveToken(second) : null;

    if (secondAsSource) {
      sourceUrl = secondAsSource.sourceUrl;
      animated = secondAsSource.animated;
      nameHint = secondAsSource.nameHint;
    } else if (firstAsSource && !second && !attachment) {
      sourceUrl = firstAsSource.sourceUrl;
      animated = firstAsSource.animated;
      nameHint = firstAsSource.nameHint;
      // user gave source only; derive name
      name = '';
    } else if (attachment && attachment.url) {
      sourceUrl = attachment.url;
      animated = isAnimatedSource(attachment.url, attachment);
    }

    if (!name) name = sanitizeName(nameHint || (attachment && attachment.name && attachment.name.replace(/\.[^.]+$/, '')) || '');

    if (!name) {
      const c = buildContainer({ title: 'addemoji', body: 'Please provide a name (alphanumeric / underscore, 2-32 chars).\n\n`+addemoji <name> <url|emoji|id|unicode|attachment>`\n`+addemoji <emoji1> <emoji2> ...` (batch)\n\nSupports **static** (png/jpg/webp) and **animated** (gif) and **Unicode emojis** (via Twemoji).' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    name = sanitizeName(name);
    if (name.length < 2 || name.length > 32) {
      const c = buildContainer({ title: 'addemoji', body: 'Emoji name must be between **2** and **32** characters.' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
    if (!sourceUrl) {
      const c = buildContainer({ title: 'addemoji', body: 'Please provide a source: image URL, custom emoji `<:n:id>` (animated supported), emoji ID, a Unicode emoji (e.g. ' + EMOJIS.fire + '), or attach an image.\n\n`+addemoji <name> <source>` or `+addemoji <e1> <e2> ...` (batch)' });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }

    try {
      const created = await createOne({
        guild: message.guild, author: message.author, sourceUrl, animated, name,
      });
      try {
        await require('../../lib/modLogger').log(message.guild, 'addemoji', {
          moderator: message.author,
          extra: {
            Name: `\`:${created.name}:\``,
            ID: `\`${created.id}\``,
            Animated: created.animated ? '`yes`' : '`no`',
            Preview: created.toString(),
          },
        });
      } catch {}
      const c = buildContainer({
        title: created.animated ? EMOJIS.vrs_verif + '・Animated emoji added' : EMOJIS.vrs_verif + '・Emoji added',
        accentColor: created.animated ? 0x48ff00 : 0x48ff00,
        body: `${created.toString()} \`:${created.name}:\`\n**ID**: \`${created.id}\`\n**Animated**: \`${created.animated ? 'yes' : 'no'}\`\n**Added by**: <@${message.author.id}>`,
        mediaUrl: created.imageURL({ size: 256 }),
      });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2], allowedMentions: { parse: [] } });
    } catch (e) {
      const c = buildContainer({ title: EMOJIS.vrs_reject + '・addemoji failed', accentColor: 0xff0000, body: `Could not add emoji.\n\nError: \`${e.message}\`` });
      return message.reply({ components: [c], flags: [MessageFlags.IsComponentsV2] });
    }
  },
};
