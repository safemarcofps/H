export const REACTIONS = [
  { file: 'angry.jpg', name: 'Angry', caption: 'For settings that definitely need another look.' },
  { file: 'cross.jpg', name: 'Confident', caption: 'Everything is configured. Probably.' },
  { file: 'eat.jpg', name: 'Snack break', caption: 'Even dashboard admins need a pause.' },
  { file: 'embarrassed.jpg', name: 'Embarrassed', caption: 'When you paste the wrong channel ID.' },
  { file: 'laugh.jpg', name: 'Laughing', caption: 'A perfectly acceptable reaction to community chaos.' },
  { file: 'run.jpg', name: 'On the move', caption: 'Setup is quick. Your community is worth it.' },
  { file: 'sad.jpg', name: 'Sad', caption: 'The bot is not in the server yet.' },
  { file: 'sleep.jpg', name: 'Sleepy', caption: 'Maintenance window? The bot is resting.' },
];

export const CHANGELOG = [
  {
    version: '2.2.0',
    date: 'Current release',
    category: 'Dashboard',
    title: 'Herox server management',
    summary: 'The dashboard now connects directly to Herox verification, jail, security, moderation, and community settings.',
    changes: [
      'Added server-aware configuration for verification, jail, safety, autoroles, invite tracking, tickets, applications, counters, and event logs.',
      'Connected per-server command toggles, aliases, and no-prefix mode to the bot command handlers.',
      'Added validated Herox configuration backups and kept the existing Discord OAuth and bot administration tools.',
    ],
  },
  {
    version: '2.1.0',
    date: 'Previous release',
    category: 'Security',
    title: 'Dashboard hardening and dependency cleanup',
    summary: 'Authentication, request handling, and stored sessions received a focused security pass.',
    changes: [
      'Added same-origin enforcement, stricter security headers, HSTS for HTTPS deployments, and no-store API responses.',
      'Credential changes now require the current password when one exists and rotate every active session.',
      'Added bounded timeouts for Discord and image requests plus stronger OTP attempt limits.',
      'Updated vulnerable transitive dependencies; the production audit reports zero known vulnerabilities.',
    ],
  },
  {
    version: 'Core',
    date: 'Available now',
    category: 'Bot',
    title: 'Moderation and community management',
    summary: 'Manage the Herox features used by your server from a permission-checked dashboard.',
    changes: [
      'Configure verification, jail roles, trusted staff, and their log destinations.',
      'Manage bot, link, abuse, and webhook protections plus per-event moderation logs.',
      'Configure autoroles, invite tracking, tickets, applications, member counters, command aliases, and backups.',
    ],
  },
];

export const FAQ_GROUPS = [
  {
    title: 'About Herox',
    items: [
      { q: 'What is Herox?', a: 'Herox is a Discord moderation and community bot with verification, jail, safety, logging, onboarding, ticket, and application tools. The dashboard lets server administrators configure supported features.' },
      { q: 'Do I need to know how to code?', a: 'No. Server setup is handled through Discord commands or the dashboard. The embed builder and template lab are optional visual tools.' },
      { q: 'Which command prefix does the bot use?', a: 'The dashboard command explorer shows the configured prefix for your deployment. The default prefix is +, for example +help.' },
      { q: 'Can I choose which features to enable?', a: 'Yes. Configure only the channels and options your community needs. Commands can also be disabled per server from the Commands page.' },
    ],
  },
  {
    title: 'Setup and permissions',
    items: [
      { q: 'Why is my server missing from the dashboard?', a: 'You must currently have the Discord Administrator permission in that server, and Herox must be present. Sign out and sign in again after inviting the bot or changing your permissions.' },
      { q: 'How do I configure verification and jail?', a: 'Select a server, open Server setup, choose the roles and log channels, then save. Herox stores these settings in the same stores used by its Discord commands.' },
      { q: 'Why did Discord reject a bot profile change?', a: 'Discord rate-limits username and image changes and may restrict profile edits for some applications. Wait before retrying and check the bot logs for the exact Discord error.' },
      { q: 'What permissions does emoji copying need?', a: 'Emoji setup uses only servers you manually create or already administer where Herox is installed. The bot needs Manage Expressions in each target server. The bot cannot create guilds or use a selfbot; the admin Emoji setup page installs the catalog in batches of up to 30.' },
    ],
  },
  {
    title: 'Safety and account access',
    items: [
      { q: 'How do I sign in?', a: 'Use Discord OAuth, or register an email and password and verify it through a Discord account with the same verified email. Email sign-in also requires a one-time code sent to your Discord DMs.' },
      { q: 'Who can access bot-wide controls?', a: 'Only configured bot owners and administrators (OWNER_IDS, ADMIN_ID, DEV_IDS, or BOT_ADMIN_IDS). Server administrators can access only servers where they currently have Administrator permission.' },
      { q: 'What is included in a server backup?', a: 'A backup contains dashboard-managed Herox settings, disabled commands, and aliases. It does not contain messages, members, channels, roles, or the full Discord server.' },
      { q: 'Does the dashboard store IP addresses?', a: 'No. The dashboard stores account metadata, password hashes, session records, OTP challenges, and audit events. It does not intentionally collect or store IP addresses.' },
      { q: 'What happens when I change my password?', a: 'If an email password already exists, you must enter it before changing credentials. Every active dashboard session is then revoked and your current browser receives a fresh session.' },
      { q: 'Where should I report a security issue?', a: 'Use the support command or your normal bot support channel. Never include passwords, session cookies, OTP codes, bot tokens, or API keys in a report.' },
    ],
  },
];

export const DOCS_SECTIONS = [
  {
    id: 'getting-started',
    title: 'Getting started',
    label: 'Start here',
    intro: 'Connect Discord, choose a server, and configure Herox community tools.',
    blocks: [
      { heading: '1. Invite the bot', body: 'Add Herox to your Discord server with the permissions required by the features you plan to use. Then open the dashboard and sign in with Discord.' },
      { heading: '2. Choose your server', body: 'The server picker only lists servers where you currently have Administrator permission and the bot is present.' },
      { heading: '3. Configure a feature', body: 'Open Server setup, choose valid channels and roles for verification, jail, safety, or community features, and save. The command explorer lists commands available in this deployment.' },
    ],
  },
  {
    id: 'verification-jail',
    title: 'Verification and jail',
    label: 'Core feature',
    intro: 'Configure trusted staff, member roles, and the log destinations used by moderation workflows.',
    blocks: [
      { heading: 'Verification', body: 'Set verified and unverified roles, verification staff roles, and the verification log channel. Role and channel choices are checked against the selected server.' },
      { heading: 'Jail', body: 'Set the jail role, authorized jailer roles, and jail log channel. Ensure Herox has permission and role hierarchy access to apply the selected role.' },
      { heading: 'Moderation logs', body: 'Choose a text channel for each supported event. Leave an event unconfigured to disable that event’s dedicated log destination.' },
    ],
  },
  {
    id: 'security-community',
    title: 'Security and community setup',
    label: 'Configuration',
    intro: 'Use server-aware selectors for Herox’s safety, onboarding, support, application, and tracking features.',
    blocks: [
      { heading: 'Safety', body: 'Toggle bot, link, abuse, and webhook protections for the selected server. Some protections may require additional Discord permissions or intents.' },
      { heading: 'Community tools', body: 'Configure autoroles, invite and join tracking logs, ticket panels and support roles, application channels, and member/voice counter channels.' },
      { heading: 'Saving settings', body: 'Only changed values are sent. The dashboard checks role, channel, and event selections before applying them through Herox’s existing settings stores.' },
    ],
  },
  {
    id: 'commands',
    title: 'Commands and aliases',
    label: 'Controls',
    intro: 'Browse prefix and slash commands loaded by the bot, change the server prefix, and manage per-server command controls.',
    blocks: [
      { heading: 'Prefix and command types', body: 'The Commands page shows prefix and slash commands loaded by the running bot. Set a server prefix there; the same persistent setting is used by the bot’s prefix commands.' },
      { heading: 'Enable and disable', body: 'Use the Commands page to toggle a command for one server. Disabling a command does not remove it from other servers.' },
      { heading: 'Custom aliases', body: 'An alias must contain 1–24 letters, numbers, underscores, or hyphens and point to an existing command. Built-in names are reserved.' },
      { heading: 'No-prefix mode', body: 'When enabled, members can use command names without the configured prefix. Use this only when your server is comfortable with looser command matching.' },
    ],
  },
  {
    id: 'backups',
    title: 'Backups and emojis',
    label: 'Server tools',
    intro: 'Move dashboard-managed settings between servers and copy missing custom emojis.',
    blocks: [
      { heading: 'Export a backup', body: 'Download a versioned JSON backup from Backups & emojis. It includes the server prefix, dashboard-managed settings, disabled commands, and aliases. Store it securely because it can contain role and user IDs.' },
      { heading: 'Restore a backup', body: 'Choose a backup for the selected server and confirm the restore. Channels, roles, members, commands, and aliases are validated before any setting is applied.' },
      { heading: 'Install emojis', body: 'Bot administrators can choose an existing eligible server and install a batch of up to 30 catalog emojis. The bot cannot create servers; invite it and grant Manage Expressions in each target first. Existing names are skipped and individual failures are reported.' },
    ],
  },
  {
    id: 'account-security',
    title: 'Account security',
    label: 'Access',
    intro: 'Discord remains the primary identity, with optional email sign-in protected by a Discord DM code.',
    blocks: [
      { heading: 'Email and password', body: 'You can link an email and password from Account security. Registration requires a verified Discord email that matches the address entered.' },
      { heading: 'One-time codes', body: 'Email sign-in sends a six-digit code to the linked Discord account. Codes expire after five minutes and are never displayed in the dashboard.' },
      { heading: 'Sessions', body: 'Changing credentials revokes every existing session and creates a fresh session for the current browser. Signing out also removes all active sessions for the account.' },
    ],
  },
  {
    id: 'themes',
    title: 'Themes',
    label: 'Appearance',
    intro: 'Choose a personal palette or publish a global dashboard theme as a bot administrator.',
    blocks: [
      { heading: 'Personal palette', body: 'Use the palette button in the top bar. Your choice is stored in this browser and does not affect other administrators.' },
      { heading: 'Global theme', body: 'Bot administrators can open Theme manager, choose a preset or custom colors, and publish it. Server administrators can set reply-card accents in their server setup.' },
      { heading: 'Available palettes', body: 'Burgundy, Velvet, Midnight, Ocean, Spectrum, Rosewood, Violet, Slate, and Mint are included.' },
    ],
  },
];

export const EMBED_PRESETS = {
  welcome: {
    title: 'Welcome to the server',
    description: 'We are glad you are here. Read the rules, pick your roles, and say hello.',
    color: '#C7B7A3',
    author: 'Herox',
    footer: 'Make yourself at home',
  },
  rules: {
    title: 'Server rules',
    description: '1. Be respectful.\n2. Keep content in the right channels.\n3. Do not spam or raid.\n4. Ask staff if you need help.',
    color: '#6D2932',
    author: 'Community guidelines',
    footer: 'Following the rules keeps the server welcoming',
  },
  applications: {
    title: 'Applications are open',
    description: 'Use the application panel to submit your response. Please read the requirements before you begin.',
    color: '#14B8A6',
    author: 'Herox',
    footer: 'A staff member will review your application',
  },
};

export const PRIVACY_SECTIONS = [
  { title: 'Information stored', body: 'The dashboard stores your Discord ID, username, avatar URL, optional email, password salt and hash, session token hashes, CSRF tokens, OTP challenge hashes, and dashboard audit events.' },
  { title: 'Information not collected', body: 'The dashboard does not intentionally collect or store IP addresses, Discord message contents, email contents, or full Discord server backups.' },
  { title: 'Discord and AI providers', body: 'Discord OAuth and Discord API requests are required for sign-in and server management. The optional Docs & AI tool sends only curated documentation and the administrator question to the configured Gemini endpoint.' },
  { title: 'Retention', body: 'Audit events are retained for 90 days. Sessions and OAuth challenges expire automatically. Server backup files are created only when an administrator downloads them.' },
  { title: 'Your controls', body: 'You can sign out to remove all dashboard sessions, change linked credentials from Account security, and request account or server-data deletion through the bot support channel.' },
];
