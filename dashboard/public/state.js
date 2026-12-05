export const PUBLIC_PAGES = new Set(['docs', 'commandsReference', 'embeds', 'variables', 'faq', 'changelog', 'privacy', 'status', 'reactions']);

export const PAGE_TITLES = {
  overview: 'Overview',
  settings: 'Server setup',
  commands: 'Commands',
  members: 'Members',
  audit: 'Audit log',
  backups: 'Backups & emojis',
  account: 'Account security',
  bot: 'Bot control',
  theme: 'Theme manager',
  docsAi: 'Docs & AI',
  users: 'Dashboard users',
  servers: 'Bot servers',
  commandStyles: 'Response designer',
  mediaGallery: 'Media Gallery',
  adminAudit: 'Global audit log',
  emojiSetup: 'Emoji setup',
  docs: 'Documentation',
  commandsReference: 'Command explorer',
  embeds: 'Embed builder',
  variables: 'Template lab',
  faq: 'FAQ',
  changelog: 'Changelog',
  privacy: 'Privacy',
  status: 'System status',
  reactions: 'Reaction gallery',
};

export const state = {
  user: null,
  csrf: '',
  prefix: '+',
  guilds: [],
  guildId: readStorage('herox_guild') || '',
  guild: null,
  page: 'overview',
  theme: null,
  presets: [],
  localPalette: readStorage('herox_palette') || '',
  commandData: null,
  bot: null,
  memberAfter: '',
  memberHistory: [],
  memberSearch: '',
  memberNext: null,
  imageCropper: null,
  embedDraft: null,
  embedFields: [],
  authMode: 'login',
};

export function readStorage(key) {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

export function writeStorage(key, value) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable in private or embedded browser contexts.
  }
}
