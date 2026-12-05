# Herox dashboard

The dashboard starts with the Discord bot after the client is ready. It stays
disabled until its OAuth and session settings are configured.

## Setup

1. Install the project dependencies with `npm install`.
2. In the Discord Developer Portal, add this exact OAuth2 redirect URI for
   local development:
   `http://localhost:3000/auth/discord/callback`.
   For a public deployment, use the exact origin in `DASHBOARD_URL` followed by
   `/auth/discord/callback`.
3. Copy the root `.env.example` to `.env` and set at least these values:

   ```env
   DASHBOARD_URL=http://localhost:3000
   DISCORD_CLIENT_SECRET=your-discord-application-client-secret
   SESSION_SECRET=replace-with-at-least-32-random-bytes
   ADMIN_ID=your-discord-user-id
   DASHBOARD_PORT=3000
   DASHBOARD_HOST=127.0.0.1
   GEMINI_API_KEY=your-google-ai-studio-api-key
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

   The bot also requires `DISCORD_TOKEN`. `DEFAULT_PREFIX` sets the fallback
   command prefix; guild-specific prefixes can be configured in the Commands
   page. Do not commit `.env` or share its contents.

   `DASHBOARD_URL` must be an origin without a path. Use HTTPS for a public
   deployment. The default host binds to localhost; use a reverse proxy for
   public access rather than binding the bot directly to an untrusted network.
   Generate `SESSION_SECRET` with a cryptographically secure random generator.
   `DISCORD_CLIENT_SECRET` is from the bot application's OAuth2 settings;
   `ADMIN_ID` is your Discord user ID, not the bot application ID.
   `GEMINI_API_KEY` and `GEMINI_MODEL` are only needed for Docs & AI.
   `gemini-2.5-flash` is deprecated; use an available model such as
   `gemini-3.5-flash-lite`.
4. Restart the bot and open `DASHBOARD_URL`.

The dashboard uses the bot application's ID from the ready Discord client, so
no separate client ID setting is needed. The default SQLite database is
`data/dashboard.sqlite`; set `DASHBOARD_DB_PATH` to choose another location.

## Access and features

Users need current Administrator permission in a server where Herox is present
to manage that server. Bot-wide profile, theme, user, server, and global audit
controls are limited to IDs listed in `OWNER_IDS`, `ADMIN_ID`, `DEV_IDS`, or
`BOT_ADMIN_IDS` (comma-separated where applicable). Add your Discord user ID to
`ADMIN_ID` to enable the bot administration pages for your account.

Server setup changes are applied through Herox's existing stores: verification,
jail, autoroles, security, moderation logging, invite tracking, tickets,
applications, counters, and reply-card colors. Command disablement and aliases
are stored per server and enforced by both prefix and slash command handlers.
The Commands page also displays the selected server's current prefix and saves
prefix changes through the same persistent setting used by the bot's prefix
commands. The command explorer includes the prefix and slash commands currently
loaded by the bot.
Bot administrators can use Emoji setup to install Herox's required custom
emojis in batches of up to 30 into existing servers they administer. The bot
must already be installed with Manage Expressions permission; new component
replies then use that server's local emoji IDs. Bots cannot create Discord
servers, and the dashboard does not use a selfbot.
The Response designer page lets bot administrators set per-command title and
body templates, literal text replacements, and optional Unicode text styling.
The Media Gallery page lists the existing gallery locations in command and
interaction files, lets administrators replace, remove, or restore them, and
supports adding HTTPS image galleries to commands. Templates can use
`{{text}}` to keep each component's original dynamic text. Discord controls
the actual message font; Unicode styles are visual text transformations.
Components V2 cards use the shared Herox/Toro-style headings, dividers, and
bullet lines while keeping Herox emoji substitutions, configured accent colors,
and managed galleries.
Herox uses shared Components V2 layouts for success, failure, rules, help,
ping, missing-permission, and bot-action errors. Their gallery slots can also be
managed from the Media Gallery page.
Server backups include the configured server prefix along with these
dashboard-managed settings; they do not contain Discord messages or server
structure.
