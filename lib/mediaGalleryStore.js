'use strict';

const crypto = require('node:crypto');
const db = require('./db');
const { MediaGalleryBuilder, MediaGalleryItemBuilder } = require('discord.js');

const GALLERIES = [
  { id: 'help.overview', label: 'Help menu banner', source: 'commands/utility/help.js', command: 'help', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'marry.proposal', label: 'Marriage proposal', source: 'commands/social/marry.js', command: 'marry', dynamic: true },
  { id: 'marry.result', label: 'Marriage response', source: 'commands/social/marry.js', command: 'marry', dynamic: true },
  { id: 'marry.accepted', label: 'Public marriage announcement', source: 'commands/social/marry.js', command: 'marry', dynamic: true },
  { id: 'ticket.panel', label: 'Ticket panel banner', source: 'commands/setup/set_ticket.js', command: 'set_ticket', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'application.panel', label: 'Application panel banner', source: 'commands/setup/setup_apply.js', command: 'setup_apply', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'serverrules.panel', label: 'Server rules banner', source: 'commands/information/serverrules.js', command: 'serverrules', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'servermap.panel', label: 'Server map banner', source: 'commands/information/servermap.js', command: 'servermap', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'], dynamic: true },
  { id: 'serverinfo.banner', label: 'Server info banner', source: 'commands/information/serverinfo.js', command: 'serverinfo', dynamic: true },
  { id: 'serverbanner.image', label: 'Server banner image', source: 'commands/information/serverbanner.js', command: 'serverbanner', dynamic: true },
  { id: 'serveravatar.image', label: 'Server icon image', source: 'commands/information/serveravatar.js', command: 'serveravatar', dynamic: true },
  { id: 'onetaprules.panel', label: 'One Tap rules banner', source: 'commands/information/onetaprules.js', command: 'onetaprules', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'role_request.panel', label: 'Role request panel banner', source: 'events/roleReqInteraction.js', dynamic: false, defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'twitter.rendered', label: 'Rendered tweet image', source: 'events/twitterInteraction.js', dynamic: true },
  { id: 'twitter.fallback', label: 'Tweet fallback image', source: 'events/twitterInteraction.js', defaultUrls: ['https://i.pinimg.com/originals/86/d4/c2/86d4c2cdf22e30b8ae35bb6ee94d0475.jpg'] },
  { id: 'server_roles.games', label: 'Self-role banner: games', source: 'events/selfRoleInteraction.js', dynamic: true },
  { id: 'server_roles.colors', label: 'Self-role banner: colors', source: 'events/selfRoleInteraction.js', dynamic: true },
  { id: 'server_roles.situation', label: 'Self-role banner: situation', source: 'events/selfRoleInteraction.js', dynamic: true },
  { id: 'server_roles.personality', label: 'Self-role banner: personality', source: 'events/selfRoleInteraction.js', dynamic: true },
  { id: 'server_roles.continents', label: 'Self-role banner: continents', source: 'events/selfRoleInteraction.js', dynamic: true },
  { id: 'server_roles.gender', label: 'Self-role banner: gender', source: 'events/selfRoleInteraction.js', dynamic: true },
  { id: 'server_roles.age', label: 'Self-role banner: age', source: 'events/selfRoleInteraction.js', dynamic: true },
  { id: 'command.banner', label: 'Member banner command', source: 'commands/information/banner.js', command: 'banner', dynamic: true },
  { id: 'command.avatar', label: 'Member avatar command', source: 'commands/information/avatar.js', command: 'avatar', dynamic: true },
  { id: 'command.hug', label: 'Hug command GIF', source: 'commands/fun/hug.js', command: 'hug', dynamic: true },
  { id: 'command.slap', label: 'Slap command GIF', source: 'commands/fun/slap.js', command: 'slap', dynamic: true },
  { id: 'command.kiss', label: 'Kiss command GIF', source: 'commands/fun/kiss.js', command: 'kiss', dynamic: true },
  { id: 'command.dance', label: 'Dance command GIF', source: 'commands/fun/dance.js', command: 'dance', dynamic: true },
  { id: 'command.cry', label: 'Cry command GIF', source: 'commands/fun/cry.js', command: 'cry', dynamic: true },
  { id: 'command.addemoji', label: 'Add emoji result image', source: 'commands/management/addemoji.js', command: 'addemoji', dynamic: true },
  { id: 'response.success', label: 'Success response gallery', source: 'lib/v2.js', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'response.failed', label: 'Failed response gallery', source: 'lib/v2.js', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'response.rules', label: 'Rules response gallery', source: 'lib/v2.js', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'response.help', label: 'Help response gallery', source: 'lib/v2.js', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'response.ping', label: 'Ping response gallery', source: 'lib/v2.js', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'response.missing_permission', label: 'Missing permission response gallery', source: 'lib/v2.js', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
  { id: 'response.bot_cannot', label: 'Bot cannot do it response gallery', source: 'lib/v2.js', defaultUrls: ['https://i.pinimg.com/originals/c9/b9/f5/c9b9f53173c6aceccf456bd7b32372b5.gif'] },
];

const galleryById = new Map(GALLERIES.map(gallery => [gallery.id, gallery]));

function getDataMap(key) {
  const data = db.getData();
  if (!data[key] || typeof data[key] !== 'object' || Array.isArray(data[key])) data[key] = {};
  return data[key];
}

function migrateCommandStyleGalleries() {
  const data = db.getData();
  if (!data.commandStyles || typeof data.commandStyles !== 'object' || Array.isArray(data.commandStyles)) return;
  const custom = getDataMap('mediaGalleryCustom');
  let changed = false;
  for (const [commandName, style] of Object.entries(data.commandStyles)) {
    if (!style || !Array.isArray(style.galleryUrls) || !style.galleryUrls.length) continue;
    const id = `legacy.${commandName}`;
    if (!custom[id]) {
      custom[id] = {
        id,
        label: 'Previously configured command gallery',
        command: commandName,
        urls: style.galleryUrls,
        enabled: true,
        mode: style.galleryMode === 'replace' ? 'replace' : 'append',
        legacy: true,
      };
    }
    delete style.galleryUrls;
    delete style.galleryMode;
    changed = true;
  }
  if (changed) db.save();
}

migrateCommandStyleGalleries();

function getUrls(id, fallbackUrls = []) {
  const overrides = getDataMap('mediaGalleryOverrides');
  const saved = overrides[id];
  if (saved) return saved.enabled && Array.isArray(saved.urls) ? [...saved.urls] : [];
  if (fallbackUrls.length) return [...fallbackUrls];
  return [...(galleryById.get(id)?.defaultUrls || [])];
}

function getGallery(id) {
  const gallery = galleryById.get(id);
  if (!gallery) return null;
  const saved = getDataMap('mediaGalleryOverrides')[id];
  const customized = Boolean(saved);
  return {
    ...gallery,
    defaultUrls: [...(gallery.defaultUrls || [])],
    urls: customized
      ? getUrls(id)
      : gallery.dynamic ? [] : getUrls(id),
    enabled: saved ? Boolean(saved.enabled) : true,
    customized,
  };
}

function listGalleries() {
  const custom = getDataMap('mediaGalleryCustom');
  return [
    ...GALLERIES.map(gallery => getGallery(gallery.id)),
    ...Object.values(custom).filter(gallery => gallery && typeof gallery === 'object').map(gallery => ({
      ...gallery,
      urls: gallery.enabled && Array.isArray(gallery.urls) ? [...gallery.urls] : [],
      custom: true,
      customized: true,
    })),
  ];
}

function saveOverride(id, config) {
  if (!galleryById.has(id)) throw new Error('Unknown media gallery.');
  getDataMap('mediaGalleryOverrides')[id] = {
    enabled: Boolean(config.enabled),
    urls: [...config.urls],
  };
  db.save();
}

function resetOverride(id) {
  if (!galleryById.has(id)) throw new Error('Unknown media gallery.');
  delete getDataMap('mediaGalleryOverrides')[id];
  db.save();
}

function addCustomGallery({ command, label, urls, mode = 'append' }) {
  const id = `custom.${crypto.randomBytes(8).toString('hex')}`;
  getDataMap('mediaGalleryCustom')[id] = {
    id,
    label,
    command: String(command).toLowerCase(),
    urls: [...urls],
    enabled: true,
    mode,
  };
  db.save();
  return id;
}

function updateCustomGallery(id, patch) {
  const custom = getDataMap('mediaGalleryCustom');
  if (!custom[id]) return false;
  custom[id] = { ...custom[id], ...patch };
  db.save();
  return true;
}

function removeCustomGallery(id) {
  const custom = getDataMap('mediaGalleryCustom');
  if (!custom[id]) return false;
  delete custom[id];
  db.save();
  return true;
}

function getCustomForCommand(commandName) {
  if (!commandName) return [];
  return Object.values(getDataMap('mediaGalleryCustom'))
    .filter(gallery => gallery && gallery.command === String(commandName).toLowerCase() && gallery.enabled && Array.isArray(gallery.urls) && gallery.urls.length)
    .map(gallery => ({ ...gallery, urls: [...gallery.urls] }));
}

function getCommandGalleryId(commandName) {
  const id = `command.${String(commandName || '').toLowerCase()}`;
  return galleryById.has(id) ? id : null;
}

function mediaGalleryComponents(id, fallbackUrls = []) {
  const urls = getUrls(id, fallbackUrls).slice(0, 10);
  if (!urls.length) return [];
  return [new MediaGalleryBuilder().addItems(
    urls.map(url => new MediaGalleryItemBuilder().setURL(url)),
  )];
}

module.exports = {
  listGalleries,
  saveOverride,
  resetOverride,
  addCustomGallery,
  updateCustomGallery,
  removeCustomGallery,
  getCustomForCommand,
  getCommandGalleryId,
  mediaGalleryComponents,
};
