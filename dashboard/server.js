import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import express from 'express';
import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { DEFAULT_THEME, THEME_PRESETS, normalizeTheme } from './public/themes.js';
import herox from './integration.cjs';

const {
  accessStore,
  aliasStore,
  dashboardStore,
  commandStyleStore,
  mediaGalleryStore,
  emojiStore,
  getGuildSettings,
  applyGuildSettings,
  getGuildPrefix,
  setGuildPrefix,
  isBotAdmin,
  listCommands,
  getGuildStats,
  getRequiredEmojis,
  LOG_CATEGORIES,
  LOG_ACTIONS,
} = herox;

const scrypt = promisify(crypto.scrypt);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PASSWORD_KEY_LENGTH = 64;
const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const OTP_LIFETIME_MS = 5 * 60 * 1000;
const AUDIT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_PROFILE_IMAGE_BYTES = 4 * 1024 * 1024;
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const aiRequestLimits = new Map();
const dashboardDocumentation = [
  'Herox is a Discord moderation and community bot with a web dashboard.',
  'Sign in with Discord OAuth. Server workspace access requires the signed-in user to have Administrator permission in a server where the bot is installed.',
  'Bot-wide profile, theme, user, server, and global audit controls require a configured bot owner or administrator ID.',
  'The bot-admin Media Gallery page manages the registered gallery slots across command and interaction files, and can add custom galleries to commands.',
  'Server setup and command controls are scoped to the selected server. Backups include dashboard-managed verification, jail, security, autorole, logging, ticket, application, counter, alias, and command settings, not the Discord server itself.',
  'Prefix commands and slash commands are listed from the commands loaded by the running bot. Server administrators can change a guild prefix from the Commands page; it uses the same persistent setting as the bot prefix commands.',
  'Herox command replies use shared Components V2 layouts. Guild accent colors and configured media galleries are applied through the shared render helpers when supported.',
  'The dashboard does not use MongoDB. Toro-compatible model operations are backed by the local SQLite adapter; the existing database path is controlled by TORO_SQLITE_PATH.',
  'Emoji copying requires Administrator permission for both source and target servers and Manage Expressions permission for the bot in the target.',
  'Bot presence persists across restarts. Discord may rate-limit username and image changes. The bot profile About text is the Discord application description.',
  'AI docs uses a server-side Gemini key from GEMINI_API_KEY and only receives this documentation plus the administrator question. Do not submit secrets, passwords, tokens, verification codes, or private server data.',
  'The dashboard includes public docs, command, embed, variable, changelog, FAQ, status, and privacy references. Signed-in server controls remain permission-checked.',
  'Nine dashboard palettes are available. Server administrators can choose a personal palette; bot administrators can publish the global palette.',
  'The dashboard does not collect IP addresses.',
].join('\n');
const discordIdPattern = /^\d{15,21}$/;

export function normalizeGuildPrefix(value) {
  if (typeof value !== 'string') return null;
  const prefix = value.trim();
  return prefix && [...prefix].length <= 5 && !/\s|`/.test(prefix) ? prefix : null;
}

export function selectEmojiBatch(items, batch, batchSize = 30) {
  if (!Array.isArray(items) || !Number.isInteger(batchSize) || batchSize < 1) return null;
  const batchCount = Math.ceil(items.length / batchSize);
  if (!Number.isInteger(batch) || batch < 1 || batch > batchCount) return null;
  const start = (batch - 1) * batchSize;
  const batchItems = items.slice(start, start + batchSize);
  return {
    items: batchItems,
    batch,
    batchCount,
    firstIndex: start + 1,
    lastIndex: start + batchItems.length,
  };
}

const dashboardSettings = {
  verifiedRoleId: { kind: 'role' },
  verifiedFemaleRoleId: { kind: 'role' },
  verificatorRoleIds: { kind: 'roles' },
  unverifiedRoleIds: { kind: 'roles' },
  verifyLogChannelId: { kind: 'channel', type: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
  jailRoleId: { kind: 'role' },
  jailerRoleIds: { kind: 'roles' },
  jailLogChannelId: { kind: 'channel', type: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
  autoroleIds: { kind: 'roles' },
  antiBots: { kind: 'boolean' },
  antiLinks: { kind: 'boolean' },
  antiAbuse: { kind: 'boolean' },
  antiWebhook: { kind: 'boolean' },
  inviteLogChannelId: { kind: 'channel', type: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
  jointrackLogChannelId: { kind: 'channel', type: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
  applicationPanelChannelId: { kind: 'channel', type: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
  applicationReviewChannelId: { kind: 'channel', type: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
  ticketCategoryId: { kind: 'channel', type: ChannelType.GuildCategory },
  ticketPanelChannelId: { kind: 'channel', type: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
  ticketSupportRoleIds: { kind: 'roles' },
  memberCounterChannelId: { kind: 'channel', type: ChannelType.GuildVoice },
  voiceCounterChannelId: { kind: 'channel', type: ChannelType.GuildVoice },
  responseAccent: { kind: 'color' },
  noPrefix: { kind: 'boolean' },
  moderationLogChannels: { kind: 'modLogs' },
};

const writeAudit = (db, actorId, actorName, action, guildId = null, details = {}) => {
  db.prepare(`
    INSERT INTO audit_logs (actor_id, actor_name, action, guild_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    actorId,
    String(actorName || actorId).slice(0, 100),
    action.slice(0, 100),
    guildId,
    serializeAuditDetails(details),
    Date.now(),
  );
};

function validateMediaUrls(value) {
  if (!Array.isArray(value) || value.length > 10) return { error: 'Add up to 10 HTTPS media URLs.' };
  const urls = [];
  for (const rawUrl of value) {
    if (typeof rawUrl !== 'string' || rawUrl.length > 2048) return { error: 'Each media URL must be 2,048 characters or fewer.' };
    const url = rawUrl.trim();
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) {
        return { error: 'Use valid HTTPS image URLs without embedded credentials.' };
      }
    } catch {
      return { error: 'Use valid HTTPS image URLs.' };
    }
    urls.push(url);
  }
  return { urls };
}

export async function startDashboard(client) {
  const publicUrl = process.env.DASHBOARD_URL;
  const discordClientSecret = process.env.DISCORD_CLIENT_SECRET;
  const cookieSecret = process.env.SESSION_SECRET;

  if (!publicUrl || !discordClientSecret || !cookieSecret) {
    console.warn('[DASHBOARD] Disabled; configure DASHBOARD_URL, DISCORD_CLIENT_SECRET, and SESSION_SECRET.');
    return;
  }
  if (!discordIdPattern.test(client.user?.id || '')) throw new Error('[DASHBOARD] The Discord client must be ready before starting the dashboard.');
  if (cookieSecret.startsWith('replace_with_') || Buffer.byteLength(cookieSecret) < 32) {
    throw new Error('[DASHBOARD] SESSION_SECRET must be a randomly generated value of at least 32 bytes.');
  }

  let baseUrl;
  try {
    baseUrl = new URL(publicUrl);
  } catch {
    throw new Error('[DASHBOARD] DASHBOARD_URL must be a valid absolute URL.');
  }
  if (!['http:', 'https:'].includes(baseUrl.protocol) || baseUrl.pathname !== '/' || baseUrl.search || baseUrl.hash) {
    throw new Error('[DASHBOARD] DASHBOARD_URL must contain only an http(s) origin.');
  }
  if (baseUrl.protocol !== 'https:' && baseUrl.hostname !== 'localhost' && baseUrl.hostname !== '127.0.0.1') {
    throw new Error('[DASHBOARD] Use HTTPS for a non-local DASHBOARD_URL.');
  }

  const redirectUri = new URL('/auth/discord/callback', baseUrl).toString();
  const databasePath = process.env.DASHBOARD_DB_PATH
    ? path.resolve(process.env.DASHBOARD_DB_PATH)
    : path.resolve(__dirname, '..', 'data', 'dashboard.sqlite');
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      discord_id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      avatar TEXT,
      email TEXT UNIQUE COLLATE NOCASE,
      password_salt TEXT,
      password_hash TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      last_login_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      discord_id TEXT NOT NULL REFERENCES users(discord_id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pending_oauth (
      state_hash TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      registration_email TEXT,
      password_salt TEXT,
      password_hash TEXT
    );
    CREATE TABLE IF NOT EXISTS otp_challenges (
      discord_id TEXT PRIMARY KEY REFERENCES users(discord_id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      guild_id TEXT,
      details TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS audit_logs_created_at ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS audit_logs_guild_created ON audit_logs(guild_id, created_at DESC);
  `);
  const pendingOAuthColumns = new Set(db.pragma('table_info(pending_oauth)').map(column => column.name));
  for (const [name, type] of [
    ['registration_email', 'TEXT'],
    ['password_salt', 'TEXT'],
    ['password_hash', 'TEXT'],
  ]) {
    if (!pendingOAuthColumns.has(name)) {
      db.exec(`ALTER TABLE pending_oauth ADD COLUMN ${name} ${type}`);
    }
  }
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  db.prepare('DELETE FROM pending_oauth WHERE expires_at <= ?').run(Date.now());
  db.prepare('DELETE FROM otp_challenges WHERE expires_at <= ?').run(Date.now());
  db.prepare('DELETE FROM audit_logs WHERE created_at <= ?').run(Date.now() - AUDIT_RETENTION_MS);

  const app = express();
  const secureCookie = baseUrl.protocol === 'https:';
  const emailAttempts = new Map();
  const guildBackupFields = new Set([...Object.keys(dashboardSettings), 'disabledCommands', 'customAliases', 'prefix']);
  const checkEmailAttempt = (email, action = 'auth') => {
    const key = `${action}:${email}`;
    const now = Date.now();
    if (emailAttempts.size >= 10000) {
      for (const [attemptEmail, attemptData] of emailAttempts) {
        if (attemptData.resetAt <= now) emailAttempts.delete(attemptEmail);
      }
      if (emailAttempts.size >= 10000 && !emailAttempts.has(key)) return false;
    }
    const attempt = emailAttempts.get(key) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (attempt.resetAt <= now) {
      attempt.count = 0;
      attempt.resetAt = now + 15 * 60 * 1000;
    }
    if (attempt.count >= 8) return false;
    attempt.count += 1;
    emailAttempts.set(key, attempt);
    return true;
  };
  app.disable('x-powered-by');
  app.use('/api/admin/bot/assets', express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '25kb' }));
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (secureCookie) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('Content-Security-Policy', [
      "default-src 'self'",
      "img-src 'self' https://cdn.discordapp.com blob:",
      "style-src 'self'",
      "script-src 'self'",
      "font-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "frame-src 'none'",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      secureCookie ? 'upgrade-insecure-requests' : '',
    ].filter(Boolean).join('; '));
    next();
  });
  app.use((req, res, next) => {
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) || !req.path.startsWith('/api/')) return next();
    const origin = req.get('origin');
    const fetchSite = req.get('sec-fetch-site');
    if (fetchSite === 'cross-site') return res.status(403).json({ error: 'Cross-site requests are not allowed.' });
    if (origin) {
      try {
        if (new URL(origin).origin !== baseUrl.origin) {
          return res.status(403).json({ error: 'Request origin is not allowed.' });
        }
      } catch {
        return res.status(403).json({ error: 'Request origin is invalid.' });
      }
    }
    next();
  });

  const cookieOptions = {
    httpOnly: true,
    secure: secureCookie,
    sameSite: 'lax',
    path: '/',
  };
  const getSetting = key => db.prepare('SELECT setting_value FROM app_settings WHERE setting_key = ?').get(key)?.setting_value ?? null;
  const setSetting = (key, value) => {
    db.prepare(`
      INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
      ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value
    `).run(key, value);
  };
  const readTheme = () => {
    try {
      return normalizeTheme(JSON.parse(getSetting('theme') || '{}'));
    } catch (error) {
      console.error('[DASHBOARD] Could not parse saved theme:', error.message);
      return { ...DEFAULT_THEME };
    }
  };
  const savedPresence = getSetting('bot.presence');
  if (savedPresence && client.user) {
    try {
      const { status, activity, activityType } = JSON.parse(savedPresence);
      client.user.setPresence({
        status,
        activities: activity ? [{ name: activity, type: activityType }] : [],
      });
    } catch (error) {
      console.error('[DASHBOARD] Could not apply saved bot presence:', error.message);
    }
  }
  const createSession = (discordId, res) => {
    const token = crypto.randomBytes(32).toString('base64url');
    const csrfToken = crypto.randomBytes(24).toString('base64url');
    const now = Date.now();
    db.prepare(`
      INSERT INTO sessions (token_hash, discord_id, csrf_token, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(hashToken(token), discordId, csrfToken, now + SESSION_LIFETIME_MS, now);
    db.prepare(`
      DELETE FROM sessions WHERE discord_id = ?
      AND token_hash NOT IN (
        SELECT token_hash FROM sessions WHERE discord_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 20
      )
    `).run(discordId, discordId);
    res.cookie('herox_session', token, { ...cookieOptions, maxAge: SESSION_LIFETIME_MS });
    return csrfToken;
  };

  const requireAuth = (req, res, next) => {
    const token = readCookie(req, 'herox_session');
    if (!token) return res.status(401).json({ error: 'Sign in to continue.' });
    const session = db.prepare(`
      SELECT sessions.discord_id, sessions.csrf_token, users.username, users.avatar, users.email, users.password_hash
      FROM sessions JOIN users USING (discord_id)
      WHERE sessions.token_hash = ? AND sessions.expires_at > ?
    `).get(hashToken(token), Date.now());
    if (!session) {
      res.clearCookie('herox_session', cookieOptions);
      return res.status(401).json({ error: 'Your session expired. Sign in again.' });
    }
    req.dashboardUser = { ...session, sessionTokenHash: hashToken(token) };
    next();
  };

  const requireCsrf = (req, res, next) => {
    if (!req.dashboardUser || req.get('x-csrf-token') !== req.dashboardUser.csrf_token) {
      return res.status(403).json({ error: 'Invalid request token. Refresh the page and try again.' });
    }
    next();
  };

  const requireGlobalAdmin = (req, res, next) => {
    if (!isBotAdmin(req.dashboardUser.discord_id)) {
      return res.status(403).json({ error: 'This page is restricted to bot administrators.' });
    }
    next();
  };

  const getAdminGuild = async (guildId, userId) => {
    if (!discordIdPattern.test(guildId)) return null;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return null;
    let member = guild.members.cache.get(userId);
    if (!member) member = await guild.members.fetch(userId).catch(() => null);
    if (!member?.permissions.has(PermissionFlagsBits.Administrator)) return null;
    return guild;
  };

  const requireGuildAdmin = async (req, res, next) => {
    const guild = await getAdminGuild(req.params.guildId, req.dashboardUser.discord_id);
    if (!guild) return res.status(403).json({ error: 'You need Administrator permission in this server, and the bot must be present.' });
    req.dashboardGuild = guild;
    next();
  };

  const createOAuthState = (res, registration = null) => {
    const state = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    db.prepare('DELETE FROM pending_oauth WHERE expires_at <= ?').run(now);
    db.prepare(`
      DELETE FROM pending_oauth WHERE state_hash NOT IN (
        SELECT state_hash FROM pending_oauth ORDER BY expires_at DESC, rowid DESC LIMIT 1500
      )
    `).run();
    db.prepare(`
      INSERT INTO pending_oauth (state_hash, expires_at, registration_email, password_salt, password_hash)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      hashToken(state),
      now + 10 * 60 * 1000,
      registration?.email || null,
      registration?.passwordSalt || null,
      registration?.passwordHash || null,
    );
    res.cookie('herox_oauth_state', state, { ...cookieOptions, maxAge: 10 * 60 * 1000 });
    const authorization = new URL('https://discord.com/oauth2/authorize');
    authorization.searchParams.set('client_id', client.user.id);
    authorization.searchParams.set('redirect_uri', redirectUri);
    authorization.searchParams.set('response_type', 'code');
    authorization.searchParams.set('scope', registration ? 'identify email' : 'identify');
    authorization.searchParams.set('state', state);
    return authorization.toString();
  };

  app.get('/auth/discord', (req, res) => {
    res.redirect(createOAuthState(res));
  });

  app.post('/api/auth/register', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (typeof password !== 'string' || password.length < 12 || password.length > 200) {
      return res.status(400).json({ error: 'Password must be between 12 and 200 characters.' });
    }
    if (!checkEmailAttempt(email, 'register')) {
      return res.status(429).json({ error: 'Too many registration attempts. Try again later.' });
    }
    if (db.prepare('SELECT discord_id FROM users WHERE email = ? COLLATE NOCASE').get(email)) {
      return res.status(409).json({ error: 'That email is already registered. Try signing in instead.' });
    }

    const passwordSalt = crypto.randomBytes(16).toString('hex');
    const passwordHash = (await scrypt(password, passwordSalt, PASSWORD_KEY_LENGTH)).toString('hex');
    const authorizationUrl = createOAuthState(res, { email, passwordSalt, passwordHash });
    res.json({ authorizationUrl });
  });

  app.get('/auth/discord/callback', async (req, res) => {
    const state = req.query.state;
    const stateCookie = readCookie(req, 'herox_oauth_state');
    res.clearCookie('herox_oauth_state', cookieOptions);
    if (typeof state !== 'string' || !stateCookie || state !== stateCookie) {
      return res.status(400).send('Discord sign-in could not be verified. Please try again.');
    }
    const pending = db.prepare('SELECT * FROM pending_oauth WHERE state_hash = ?').get(hashToken(state));
    db.prepare('DELETE FROM pending_oauth WHERE state_hash = ?').run(hashToken(state));
    if (!pending || pending.expires_at <= Date.now()) {
      return res.status(400).send('Discord sign-in expired. Please try again.');
    }
    if (typeof req.query.code !== 'string') {
      return res.status(400).send('Discord sign-in was not completed.');
    }

    let tokenResponse;
    try {
      tokenResponse = await fetchBounded('https://discord.com/api/v10/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: client.user.id,
          client_secret: discordClientSecret,
          grant_type: 'authorization_code',
          code: req.query.code,
          redirect_uri: redirectUri,
        }),
      }, 10_000, 1_048_576);
    } catch (error) {
      console.error('[DASHBOARD] Discord token exchange failed:', error.message);
      return res.status(502).send('Discord sign-in failed. Please try again.');
    }
    if (!tokenResponse.ok) {
      console.error('[DASHBOARD] Discord token exchange failed:', tokenResponse.status);
      return res.status(502).send('Discord sign-in failed. Please try again.');
    }
    const tokenData = await tokenResponse.json().catch(() => null);
    if (typeof tokenData?.access_token !== 'string' || !tokenData.access_token) {
      console.error('[DASHBOARD] Discord token response did not include an access token.');
      return res.status(502).send('Discord sign-in failed. Please try again.');
    }
    let profileResponse;
    try {
      profileResponse = await fetchBounded('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }, 10_000, 1_048_576);
    } catch (error) {
      console.error('[DASHBOARD] Discord profile request failed:', error.message);
      return res.status(502).send('Could not read your Discord profile. Please try again.');
    }
    if (!profileResponse.ok) {
      console.error('[DASHBOARD] Discord profile request failed:', profileResponse.status);
      return res.status(502).send('Could not read your Discord profile. Please try again.');
    }
    const profile = await profileResponse.json().catch(() => null);
    if (!discordIdPattern.test(profile?.id)) return res.status(502).send('Discord returned an invalid account.');

    const now = Date.now();
    const avatar = profile.avatar
      ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png?size=128`
      : null;
    const username = String(profile.global_name || profile.username || '').trim().slice(0, 100);
    if (!username) return res.status(502).send('Discord returned an invalid account.');
    if (pending.registration_email) {
      if (profile.verified !== true || normalizeEmail(profile.email) !== pending.registration_email) {
        return res.status(403).send('Registration requires a verified Discord email matching the address you entered.');
      }
      const emailExists = db.prepare('SELECT discord_id FROM users WHERE email = ? COLLATE NOCASE').get(pending.registration_email);
      if (emailExists) return res.status(409).send('That email is already registered. Please sign in instead.');
      const linkedAccount = db.prepare('SELECT email FROM users WHERE discord_id = ?').get(profile.id);
      if (linkedAccount?.email) {
        return res.status(409).send('This Discord account already has an email login. Sign in with Discord and manage it in Account security.');
      }
      try {
        db.prepare(`
          INSERT INTO users (
            discord_id, username, avatar, email, password_salt, password_hash,
            created_at, updated_at, last_login_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(discord_id) DO UPDATE SET
            username = excluded.username,
            avatar = excluded.avatar,
            email = excluded.email,
            password_salt = excluded.password_salt,
            password_hash = excluded.password_hash,
            updated_at = excluded.updated_at,
            last_login_at = excluded.last_login_at
        `).run(
          profile.id,
          username,
          avatar,
          pending.registration_email,
          pending.password_salt,
          pending.password_hash,
          now,
          now,
          now,
        );
      } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
          return res.status(409).send('That email or Discord account is already registered. Please sign in instead.');
        }
        throw error;
      }
    } else {
      db.prepare(`
        INSERT INTO users (discord_id, username, avatar, created_at, updated_at, last_login_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(discord_id) DO UPDATE SET
          username = excluded.username,
          avatar = excluded.avatar,
          updated_at = excluded.updated_at,
          last_login_at = excluded.last_login_at
      `).run(profile.id, username, avatar, now, now, now);
    }
    createSession(profile.id, res);
    writeAudit(db, profile.id, username, pending.registration_email ? 'auth.email.registered' : 'auth.discord.login');
    res.redirect('/?signedIn=1');
  });

  app.post('/api/auth/email/login', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!isValidEmail(email) || typeof password !== 'string' || password.length > 200) {
      return res.status(400).json({ error: 'Enter a valid email address and password.' });
    }
    const now = Date.now();
    if (!checkEmailAttempt(email, 'login')) return res.status(429).json({ error: 'Too many sign-in attempts. Try again later.' });

    const account = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email);
    if (!account?.password_hash || !account.password_salt) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    const candidate = await scrypt(password, account.password_salt, PASSWORD_KEY_LENGTH);
    const expected = Buffer.from(account.password_hash, 'hex');
    if (expected.length !== candidate.length || !crypto.timingSafeEqual(expected, candidate)) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }

    const previousChallenge = db.prepare('SELECT created_at FROM otp_challenges WHERE discord_id = ?').get(account.discord_id);
    if (previousChallenge && Date.now() - previousChallenge.created_at < 60_000) {
      return res.status(429).json({ error: 'A verification code was sent recently. Check your Discord DMs and try again shortly.' });
    }
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    db.prepare(`
      INSERT INTO otp_challenges (discord_id, code_hash, expires_at, attempts, created_at)
      VALUES (?, ?, ?, 0, ?)
      ON CONFLICT(discord_id) DO UPDATE SET
        code_hash = excluded.code_hash,
        expires_at = excluded.expires_at,
        attempts = 0,
        created_at = excluded.created_at
    `).run(account.discord_id, hashOtp(code, cookieSecret), now + OTP_LIFETIME_MS, now);
    try {
      const discordUser = await client.users.fetch(account.discord_id);
      await discordUser.send(`Your Herox dashboard sign-in code is **${code}**. It expires in 5 minutes. If you did not request this, ignore this message.`);
    } catch (error) {
      db.prepare('DELETE FROM otp_challenges WHERE discord_id = ?').run(account.discord_id);
      console.error('[DASHBOARD] Could not deliver Discord verification code:', error.message);
      return res.status(502).json({ error: 'Could not send a verification code. Check that the bot can DM your Discord account, then try Discord sign-in.' });
    }
    res.json({ ok: true, requiresOtp: true });
  });

  app.post('/api/auth/email/verify', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const code = req.body?.code;
    if (!isValidEmail(email) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Enter the six-digit code sent to your Discord DMs.' });
    }
    if (!checkEmailAttempt(email, 'verify')) return res.status(429).json({ error: 'Too many verification attempts. Try again later.' });
    const account = db.prepare('SELECT discord_id, username FROM users WHERE email = ? COLLATE NOCASE').get(email);
    const challenge = account && db.prepare('SELECT * FROM otp_challenges WHERE discord_id = ?').get(account.discord_id);
    if (!challenge || challenge.expires_at <= Date.now() || challenge.attempts >= 5) {
      if (challenge) db.prepare('DELETE FROM otp_challenges WHERE discord_id = ?').run(account.discord_id);
      return res.status(401).json({ error: 'That code expired or is no longer valid. Sign in again to request a new one.' });
    }
    const expected = Buffer.from(challenge.code_hash, 'hex');
    const candidate = Buffer.from(hashOtp(code, cookieSecret), 'hex');
    if (expected.length !== candidate.length || !crypto.timingSafeEqual(expected, candidate)) {
      db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE discord_id = ?').run(account.discord_id);
      return res.status(401).json({ error: 'That verification code is incorrect.' });
    }
    db.prepare('DELETE FROM otp_challenges WHERE discord_id = ?').run(account.discord_id);
    db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE discord_id = ?').run(Date.now(), Date.now(), account.discord_id);
    const csrfToken = createSession(account.discord_id, res);
    writeAudit(db, account.discord_id, account.username, 'auth.email_otp.login');
    res.json({ ok: true, csrfToken });
  });

  app.get('/api/me', requireAuth, (req, res) => {
    res.json({
      user: {
        id: req.dashboardUser.discord_id,
        username: req.dashboardUser.username,
        avatar: req.dashboardUser.avatar,
        email: req.dashboardUser.email,
        hasPassword: Boolean(req.dashboardUser.password_hash),
        isBotAdmin: isBotAdmin(req.dashboardUser.discord_id),
      },
      csrfToken: req.dashboardUser.csrf_token,
      prefix: accessStore.getPrefix(),
    });
  });

  app.post('/api/logout', requireAuth, requireCsrf, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE discord_id = ?').run(req.dashboardUser.discord_id);
    res.clearCookie('herox_session', cookieOptions);
    res.json({ ok: true });
  });

  app.post('/api/account/password', requireAuth, requireCsrf, async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    const currentPassword = req.body?.currentPassword;
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (typeof password !== 'string' || password.length < 12 || password.length > 200) {
      return res.status(400).json({ error: 'Password must be between 12 and 200 characters.' });
    }
    const account = db.prepare('SELECT discord_id, password_salt, password_hash FROM users WHERE discord_id = ?')
      .get(req.dashboardUser.discord_id);
    if (!checkEmailAttempt(req.dashboardUser.discord_id, 'account-password')) {
      return res.status(429).json({ error: 'Too many credential changes. Try again later.' });
    }
    if (account?.password_hash) {
      if (typeof currentPassword !== 'string' || !currentPassword) {
        return res.status(400).json({ error: 'Enter your current password to change account credentials.' });
      }
      const candidate = await scrypt(currentPassword, account.password_salt, PASSWORD_KEY_LENGTH);
      const expected = Buffer.from(account.password_hash, 'hex');
      if (expected.length !== candidate.length || !crypto.timingSafeEqual(expected, candidate)) {
        return res.status(403).json({ error: 'The current password is incorrect.' });
      }
    }
    const existing = db.prepare('SELECT discord_id FROM users WHERE email = ? COLLATE NOCASE').get(email);
    if (existing && existing.discord_id !== req.dashboardUser.discord_id) {
      return res.status(409).json({ error: 'That email is already linked to another dashboard account.' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = (await scrypt(password, salt, PASSWORD_KEY_LENGTH)).toString('hex');
    const updateAccount = db.transaction(() => {
      db.prepare(`
        UPDATE users SET email = ?, password_salt = ?, password_hash = ?, updated_at = ?
        WHERE discord_id = ?
      `).run(email, salt, passwordHash, Date.now(), req.dashboardUser.discord_id);
      db.prepare('DELETE FROM sessions WHERE discord_id = ?').run(req.dashboardUser.discord_id);
      db.prepare('DELETE FROM otp_challenges WHERE discord_id = ?').run(req.dashboardUser.discord_id);
    });
    updateAccount();
    const csrfToken = createSession(req.dashboardUser.discord_id, res);
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'account.email_password.enabled');
    res.json({ ok: true, csrfToken });
  });

  app.get('/api/guilds', requireAuth, async (req, res) => {
    const accessibleGuilds = await mapLimit([...client.guilds.cache.values()], 5, async guild => {
      const member = guild.members.cache.get(req.dashboardUser.discord_id)
        || await guild.members.fetch(req.dashboardUser.discord_id).catch(() => null);
      if (!member?.permissions.has(PermissionFlagsBits.Administrator)) return null;
      return {
        id: guild.id,
        name: guild.name,
        icon: guild.iconURL({ size: 128 }),
        memberCount: guild.memberCount,
        ownerId: guild.ownerId,
      };
    });
    const guilds = accessibleGuilds.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
    res.json({ guilds });
  });

  app.get('/api/guilds/:guildId', requireAuth, requireGuildAdmin, (req, res) => {
    const config = getGuildSettings(req.dashboardGuild.id);
    const textChannels = [...req.dashboardGuild.channels.cache.values()]
      .filter(channel => [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type))
      .map(channel => ({ id: channel.id, name: channel.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    res.json({
      guild: {
        id: req.dashboardGuild.id,
        name: req.dashboardGuild.name,
        icon: req.dashboardGuild.iconURL({ size: 128 }),
        memberCount: req.dashboardGuild.memberCount,
      },
      config,
      options: {
        voiceChannels: [...req.dashboardGuild.channels.cache.values()]
          .filter(channel => channel.type === ChannelType.GuildVoice)
          .map(channel => ({ id: channel.id, name: channel.name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        categories: [...req.dashboardGuild.channels.cache.values()]
          .filter(channel => channel.type === ChannelType.GuildCategory)
          .map(channel => ({ id: channel.id, name: channel.name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        textChannels,
        roles: [...req.dashboardGuild.roles.cache.values()]
          .filter(role => role.id !== req.dashboardGuild.id && !role.managed)
          .map(role => ({ id: role.id, name: role.name }))
          .sort((a, b) => b.position - a.position || a.name.localeCompare(b.name)),
        logCategories: Object.entries(LOG_CATEGORIES).map(([id, category]) => ({
          id,
          label: category.label,
          actions: category.actions,
        })),
      },
      stats: getGuildStats(req.dashboardGuild.id, req.dashboardGuild),
    });
  });

  app.patch('/api/guilds/:guildId/settings', requireAuth, requireCsrf, requireGuildAdmin, async (req, res) => {
    const input = req.body?.settings;
    if (!input || typeof input !== 'object' || Array.isArray(input) || !Object.keys(input).length) {
      return res.status(400).json({ error: 'Provide at least one setting to update.' });
    }
    const updates = {};
    for (const [key, value] of Object.entries(input)) {
      const schema = dashboardSettings[key];
      if (!schema) return res.status(400).json({ error: `The setting "${key}" cannot be changed here.` });
      const result = await validateSetting(req.dashboardGuild, value, schema);
      if (result.error) return res.status(400).json({ error: `${key}: ${result.error}` });
      updates[key] = result.value;
    }
    applyGuildSettings(req.dashboardGuild.id, updates);
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'guild.settings.updated', req.dashboardGuild.id, { keys: Object.keys(updates) });

    res.json({ ok: true, updated: Object.keys(updates), warnings: [] });
  });

  app.get('/api/guilds/:guildId/commands', requireAuth, requireGuildAdmin, async (req, res) => {
    const config = dashboardStore.getConfig(req.dashboardGuild.id);
    res.json({
      commands: listCommands(client),
      disabled: config.disabledCommands,
      aliases: config.aliases,
      noPrefix: Boolean(getGuildSettings(req.dashboardGuild.id).noPrefix),
      prefix: await getGuildPrefix(req.dashboardGuild.id),
    });
  });

  app.patch('/api/guilds/:guildId/prefix', requireAuth, requireCsrf, requireGuildAdmin, async (req, res) => {
    const prefix = normalizeGuildPrefix(req.body?.prefix);
    if (!prefix) {
      return res.status(400).json({ error: 'Prefix must be 1–5 characters with no spaces or backticks.' });
    }
    await setGuildPrefix(req.dashboardGuild.id, prefix);
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'guild.prefix.updated', req.dashboardGuild.id, { prefix });
    res.json({ ok: true, prefix });
  });

  app.patch('/api/guilds/:guildId/commands', requireAuth, requireCsrf, requireGuildAdmin, async (req, res) => {
    const { name, disabled } = req.body || {};
    if (typeof name !== 'string' || typeof disabled !== 'boolean') return res.status(400).json({ error: 'Provide a command name and disabled state.' });
    const command = listCommands(client).find(item => item.name === name);
    if (!command) return res.status(404).json({ error: 'Command not found.' });
    dashboardStore.setCommandDisabled(req.dashboardGuild.id, command.name, disabled);
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, disabled ? 'guild.command.disabled' : 'guild.command.enabled', req.dashboardGuild.id, { command: command.name });
    res.json({ ok: true });
  });

  app.put('/api/guilds/:guildId/aliases', requireAuth, requireCsrf, requireGuildAdmin, (req, res) => {
    const alias = String(req.body?.alias || '').trim().toLowerCase();
    const target = String(req.body?.target || '').trim().toLowerCase();
    if (!/^[a-z0-9_-]{1,24}$/.test(alias)) return res.status(400).json({ error: 'Alias must be 1–24 letters, numbers, underscores, or hyphens.' });
    const commands = listCommands(client);
    const targetCommand = commands.find(command => command.name === target && command.prefix);
    if (!targetCommand) return res.status(400).json({ error: 'Choose a valid prefix command.' });
    const builtInAlias = commands.some(command => command.name === alias || command.aliases.some(item => item.toLowerCase() === alias));
    if (['__proto__', 'prototype', 'constructor'].includes(alias) || builtInAlias || aliasStore.resolve(alias)) {
      return res.status(409).json({ error: 'That name is already a built-in command or alias.' });
    }
    dashboardStore.setAlias(req.dashboardGuild.id, alias, targetCommand.name);
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'guild.alias.created', req.dashboardGuild.id, { alias, target: targetCommand.name });
    res.json({ ok: true });
  });

  app.delete('/api/guilds/:guildId/aliases/:alias', requireAuth, requireCsrf, requireGuildAdmin, (req, res) => {
    const alias = String(req.params.alias || '').trim().toLowerCase();
    if (!dashboardStore.removeAlias(req.dashboardGuild.id, alias)) return res.status(404).json({ error: 'Custom alias not found.' });
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'guild.alias.deleted', req.dashboardGuild.id, { alias });
    res.json({ ok: true });
  });

  app.get('/api/reference/commands', (req, res) => {
    res.json({ commands: listCommands(client), prefix: accessStore.getPrefix() });
  });

  app.get('/api/health', (req, res) => {
    res.json({
      status: client.isReady?.() ? 'operational' : 'starting',
      guilds: client.guilds.cache.size,
      latency: Number.isFinite(client.ws?.ping) ? Math.round(client.ws.ping) : null,
      uptime: client.uptime || 0,
      version: '2.2.0',
    });
  });

  app.get('/api/guilds/:guildId/members', requireAuth, requireGuildAdmin, async (req, res) => {
    const requestedLimit = Number(req.query.limit);
    const limit = Number.isInteger(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 50;
    const after = typeof req.query.after === 'string' && discordIdPattern.test(req.query.after) ? req.query.after : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const members = search
      ? await req.dashboardGuild.members.search({ query: search, limit })
      : await req.dashboardGuild.members.list({ limit, after });
    const rows = [...members.values()].map(member => ({
      id: member.id,
      username: member.user.username,
      displayName: member.displayName,
      avatar: member.displayAvatarURL({ size: 64 }),
      bot: member.user.bot,
      roles: member.roles.cache.filter(role => role.id !== req.dashboardGuild.id).map(role => role.name).slice(0, 5),
      administrator: member.permissions.has(PermissionFlagsBits.Administrator),
    }));
    res.json({ members: rows, next: !search && rows.length === limit ? rows[rows.length - 1].id : null });
  });

  app.get('/api/guilds/:guildId/audit', requireAuth, requireGuildAdmin, (req, res) => {
    const logs = db.prepare(`
      SELECT id, actor_id, actor_name, action, guild_id, details, created_at
      FROM audit_logs WHERE guild_id = ?
      ORDER BY id DESC LIMIT 100
    `).all(req.dashboardGuild.id);
    res.json({ logs: logs.map(parseAuditRow) });
  });

  app.get('/api/guilds/:guildId/backup', requireAuth, requireGuildAdmin, async (req, res) => {
    const config = getGuildSettings(req.dashboardGuild.id);
    const commandConfig = dashboardStore.getConfig(req.dashboardGuild.id);
    config.disabledCommands = commandConfig.disabledCommands;
    config.customAliases = commandConfig.aliases;
    config.prefix = await getGuildPrefix(req.dashboardGuild.id);
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'guild.backup.exported', req.dashboardGuild.id);
    res.json({
      format: 'herox-guild-backup',
      version: 1,
      guild: { id: req.dashboardGuild.id, name: req.dashboardGuild.name },
      createdAt: new Date().toISOString(),
      config,
    });
  });

  app.post('/api/guilds/:guildId/backup', requireAuth, requireCsrf, requireGuildAdmin, async (req, res) => {
    const backup = req.body;
    if (backup?.format !== 'herox-guild-backup' || backup.version !== 1 || !backup.config || typeof backup.config !== 'object' || Array.isArray(backup.config)) {
      return res.status(400).json({ error: 'This is not a supported Herox server backup.' });
    }
    const commands = listCommands(client);
    const commandsByName = new Map(commands.map(command => [command.name, command]));
    const config = {};
    for (const [key, value] of Object.entries(backup.config)) {
      if (!guildBackupFields.has(key)) return res.status(400).json({ error: `Backup contains an unsupported setting: ${key}.` });
      if (dashboardSettings[key]) {
        const checked = await validateSetting(req.dashboardGuild, value, dashboardSettings[key]);
        if (checked.error) return res.status(400).json({ error: `${key} ${checked.error}` });
        config[key] = checked.value;
      } else if (key === 'disabledCommands') {
        if (!Array.isArray(value) || value.length > commands.size || value.some(name => typeof name !== 'string' || !commandsByName.has(name))) {
          return res.status(400).json({ error: 'disabledCommands contains an invalid command.' });
        }
        config[key] = [...new Set(value)];
      } else if (key === 'customAliases') {
        if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 100) {
          return res.status(400).json({ error: 'customAliases must be an object with at most 100 entries.' });
        }
        const aliases = {};
        for (const [alias, target] of Object.entries(value)) {
          const reserved = commands.some(command => command.name === alias || command.aliases.some(item => item.toLowerCase() === alias));
          if (!/^[a-z0-9_-]{1,24}$/.test(alias) || ['__proto__', 'prototype', 'constructor'].includes(alias) || reserved || aliasStore.resolve(alias) || typeof target !== 'string' || !commandsByName.has(target)) {
            return res.status(400).json({ error: 'customAliases contains an invalid alias or command.' });
          }
          aliases[alias] = target;
        }
        config[key] = aliases;
      } else if (key === 'prefix') {
        const prefix = normalizeGuildPrefix(value);
        if (!prefix) {
          return res.status(400).json({ error: 'prefix must be 1–5 characters with no spaces or backticks.' });
        }
        config[key] = prefix;
      }
    }
    const settingUpdates = Object.fromEntries(
      Object.entries(config).filter(([key]) => Object.hasOwn(dashboardSettings, key)),
    );
    const commandUpdates = {};
    if (Object.hasOwn(config, 'disabledCommands')) commandUpdates.disabledCommands = config.disabledCommands;
    if (Object.hasOwn(config, 'customAliases')) commandUpdates.aliases = config.customAliases;
    if (Object.keys(settingUpdates).length) applyGuildSettings(req.dashboardGuild.id, settingUpdates);
    if (Object.keys(commandUpdates).length) dashboardStore.replaceConfig(req.dashboardGuild.id, commandUpdates);
    if (Object.hasOwn(config, 'prefix')) await setGuildPrefix(req.dashboardGuild.id, config.prefix);
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'guild.backup.imported', req.dashboardGuild.id, { fields: Object.keys(config) });
    res.json({ ok: true, restored: Object.keys(config).length });
  });

  app.get('/api/guilds/:guildId/emojis', requireAuth, requireGuildAdmin, async (req, res) => {
    const emojis = await req.dashboardGuild.emojis.fetch();
    res.json({
      emojis: [...emojis.values()].map(emoji => ({
        id: emoji.id,
        name: emoji.name,
        animated: emoji.animated,
        url: emoji.imageURL(),
      })),
    });
  });

  app.post('/api/guilds/:guildId/emojis/copy', requireAuth, requireCsrf, requireGuildAdmin, async (req, res) => {
    const targetGuildId = typeof req.body?.targetGuildId === 'string' ? req.body.targetGuildId : '';
    const targetGuild = await getAdminGuild(targetGuildId, req.dashboardUser.discord_id);
    if (!targetGuild) return res.status(403).json({ error: 'You need Administrator permission in the target server, and the bot must be present there.' });
    if (targetGuild.id === req.dashboardGuild.id) return res.status(400).json({ error: 'Choose a different target server.' });
    const botMember = await targetGuild.members.fetch(client.user.id).catch(() => null);
    if (!botMember?.permissions.has(PermissionFlagsBits.ManageGuildExpressions)) {
      return res.status(403).json({ error: 'The bot needs Manage Expressions permission in the target server.' });
    }
    const [sourceEmojis, targetEmojis] = await Promise.all([
      req.dashboardGuild.emojis.fetch(),
      targetGuild.emojis.fetch(),
    ]);
    const existingNames = new Set([...targetEmojis.values()].map(emoji => emoji.name.toLowerCase()));
    const result = { copied: [], skipped: [], failed: [] };
    for (const emoji of sourceEmojis.values()) {
      const name = emoji.name || '';
      if (existingNames.has(name.toLowerCase())) {
        result.skipped.push(name);
        continue;
      }
      try {
        const imageResponse = await fetchBounded(emoji.imageURL(), {}, 10_000, 256 * 1024);
        if (!imageResponse.ok) throw new Error('image_unavailable');
        const image = imageResponse.buffer;
        if (!image.length || image.length > 256 * 1024) throw new Error('image_too_large');
        await targetGuild.emojis.create({ attachment: image, name });
        existingNames.add(name.toLowerCase());
        result.copied.push(name);
      } catch (error) {
        console.error(`[DASHBOARD] Could not copy emoji ${emoji.id}:`, error.message);
        result.failed.push({ name, reason: error.message === 'image_too_large' ? 'image_too_large' : 'discord_or_image_error' });
      }
    }
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'guild.emojis.copied', req.dashboardGuild.id, {
      targetGuildId,
      copied: result.copied.length,
      skipped: result.skipped.length,
      failed: result.failed.length,
    });
    res.json(result);
  });

  app.get('/api/admin/bot', requireAuth, requireGlobalAdmin, (req, res) => {
    res.json({
      bot: {
        username: client.user.username,
        tag: client.user.tag,
        avatar: client.user.displayAvatarURL({ size: 128 }),
        banner: client.user.bannerURL({ size: 512 }),
        applicationDescription: client.application?.description || '',
        applicationBanner: client.application?.coverURL({ size: 512 }) || null,
        status: client.user.presence?.status || 'online',
        activity: client.user.presence?.activities?.[0]?.name || '',
        activityType: client.user.presence?.activities?.[0]?.type ?? 0,
        latency: Number.isFinite(client.ws.ping) ? Math.round(client.ws.ping) : null,
        uptime: client.uptime,
        guilds: client.guilds.cache.size,
        users: client.guilds.cache.reduce((total, guild) => total + guild.memberCount, 0),
      },
    });
  });

  app.get('/api/admin/diagnostics', requireAuth, requireGlobalAdmin, (req, res) => {
    let database = 'ready';
    try {
      db.prepare('SELECT 1').get();
    } catch (error) {
      database = 'error';
      console.error('[DASHBOARD] Diagnostics database check failed:', error.message);
    }
    const memory = process.memoryUsage();
    const commands = listCommands(client);
    res.json({
      database,
      nodeVersion: process.version,
      processUptime: Math.floor(process.uptime()),
      memory: { rss: memory.rss, heapUsed: memory.heapUsed, heapTotal: memory.heapTotal },
      bot: {
        ready: Boolean(client.isReady?.()),
        latency: Number.isFinite(client.ws?.ping) ? Math.round(client.ws.ping) : null,
        guilds: client.guilds.cache.size,
        commandCount: commands.length,
        prefixCommands: commands.filter(command => command.prefix).length,
        slashCommands: commands.filter(command => command.slash).length,
      },
      dashboard: {
        registeredUsers: db.prepare('SELECT COUNT(*) AS count FROM users').get().count,
        activeSessions: db.prepare('SELECT COUNT(*) AS count FROM sessions WHERE expires_at > ?').get(Date.now()).count,
      },
    });
  });

  app.patch('/api/admin/bot', requireAuth, requireCsrf, requireGlobalAdmin, async (req, res) => {
    const { status, activity, activityType, username, description } = req.body || {};
    const allowedStatuses = new Set(['online', 'idle', 'dnd', 'invisible']);
    const allowedActivityTypes = new Set([0, 2, 3, 5]);
    if (status !== undefined && !allowedStatuses.has(status)) return res.status(400).json({ error: 'Choose a valid online status.' });
    if (activity !== undefined && (typeof activity !== 'string' || activity.length > 128)) return res.status(400).json({ error: 'Activity must be 128 characters or fewer.' });
    if (activityType !== undefined && !allowedActivityTypes.has(activityType)) return res.status(400).json({ error: 'Choose a supported activity type.' });
    if (username !== undefined && (typeof username !== 'string' || username.trim().length < 2 || username.trim().length > 32)) {
      return res.status(400).json({ error: 'Bot username must be between 2 and 32 characters.' });
    }
    if (description !== undefined && (typeof description !== 'string' || description.length > 400)) {
      return res.status(400).json({ error: 'Application description must be 400 characters or fewer.' });
    }
    try {
      if (status !== undefined || activity !== undefined || activityType !== undefined) {
        const currentActivity = client.user.presence?.activities?.[0];
        const nextActivity = activity === undefined ? currentActivity?.name : activity.trim();
        const nextActivityType = activityType ?? currentActivity?.type ?? 0;
        const nextStatus = status || client.user.presence?.status || 'online';
        client.user.setPresence({
          status: nextStatus,
          activities: nextActivity ? [{ name: nextActivity, type: nextActivityType }] : [],
        });
        setSetting('bot.presence', JSON.stringify({
          status: nextStatus,
          activity: nextActivity || '',
          activityType: nextActivityType,
        }));
      }
      if (username !== undefined && username.trim() !== client.user.username) {
        await client.user.setUsername(username.trim());
      }
      if (description !== undefined && !client.application) {
        throw new Error('Discord application profile is not available.');
      }
      if (description !== undefined && description !== client.application.description) {
        await client.application.edit({ description });
      }
    } catch (error) {
      console.error('[DASHBOARD] Discord bot profile update failed:', error.message);
      return res.status(502).json({ error: 'Discord rejected the profile update. Check your bot permissions and Discord rate limits.' });
    }
    const changed = Object.keys(req.body || {});
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'admin.bot.updated', null, { fields: changed });
    res.json({ ok: true });
  });

  app.patch('/api/admin/bot/assets', requireAuth, requireCsrf, requireGlobalAdmin, async (req, res) => {
    const { kind, dataUrl } = req.body || {};
    if (!['avatar', 'banner'].includes(kind)) return res.status(400).json({ error: 'Choose a bot avatar or banner.' });
    const decoded = decodeImageDataUrl(dataUrl);
    if (decoded.error) return res.status(400).json({ error: decoded.error });
    try {
      if (kind === 'avatar') await client.user.setAvatar(decoded.buffer);
      else await client.user.setBanner(decoded.buffer);
    } catch (error) {
      console.error(`[DASHBOARD] Bot ${kind} update failed:`, error.message);
      return res.status(502).json({ error: `Discord rejected the bot ${kind}. Check the image format and Discord rate limits.` });
    }
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, `admin.bot.${kind}.updated`);
    res.json({ ok: true });
  });

  app.get('/api/theme', (req, res) => {
    const theme = readTheme();
    res.json({
      theme: {
        palette: theme.palette,
        dashboardAccent: theme.dashboardAccent,
        dashboardBackground: theme.dashboardBackground,
      },
      presets: Object.entries(THEME_PRESETS).map(([id, preset]) => ({ id, ...preset })),
    });
  });

  app.get('/api/admin/theme', requireAuth, requireGlobalAdmin, (req, res) => {
    res.json({ theme: readTheme() });
  });

  app.patch('/api/admin/theme', requireAuth, requireCsrf, requireGlobalAdmin, (req, res) => {
    const { palette, dashboardAccent, dashboardBackground } = req.body || {};
    if (palette !== undefined && !Object.hasOwn(THEME_PRESETS, palette)) {
      return res.status(400).json({ error: 'Choose one of the available dashboard palettes.' });
    }
    const nextTheme = normalizeTheme({ ...readTheme(), ...(palette ? { palette } : {}) });
    for (const [key, value] of Object.entries({ dashboardAccent, dashboardBackground })) {
      if (value === undefined) continue;
      if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) {
        return res.status(400).json({ error: `${key} must be a six-digit hex color.` });
      }
      nextTheme[key] = value.toUpperCase();
    }
    if (palette && dashboardAccent === undefined && dashboardBackground === undefined) {
      nextTheme.dashboardAccent = THEME_PRESETS[palette].dashboardAccent;
      nextTheme.dashboardBackground = THEME_PRESETS[palette].dashboardBackground;
    }
    setSetting('theme', JSON.stringify(nextTheme));
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'admin.theme.updated', null, { theme: nextTheme });
    res.json({ theme: nextTheme });
  });

  app.get('/api/admin/ai/docs/status', requireAuth, requireGlobalAdmin, (req, res) => {
    res.json({
      configured: Boolean(process.env.GEMINI_API_KEY),
      model: getGeminiModel(),
    });
  });

  app.post('/api/admin/ai/docs', requireAuth, requireCsrf, requireGlobalAdmin, async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(503).json({ error: 'AI docs is not configured. Add a rotated GEMINI_API_KEY to the bot environment and restart.' });
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt || prompt.length > 2000) return res.status(400).json({ error: 'Enter a question of 1–2000 characters.' });
    const modes = {
      general: 'Give a concise answer based on the supplied documentation.',
      setup: 'Give a numbered setup walkthrough using only supported Herox dashboard and bot features.',
      commands: 'Focus on command behavior, prefix versus slash usage, aliases, and per-server command controls.',
      troubleshooting: 'Troubleshoot methodically: identify likely causes, give safe checks, and state when the documentation is insufficient.',
    };
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'general';
    if (!Object.hasOwn(modes, mode)) return res.status(400).json({ error: 'Choose a supported docs-assistant mode.' });
    const now = Date.now();
    const key = req.dashboardUser.discord_id;
    const limit = aiRequestLimits.get(key);
    if (limit && limit.resetAt > now && limit.count >= 10) {
      return res.status(429).json({ error: 'AI docs limit reached. Try again in a few minutes.' });
    }
    aiRequestLimits.set(key, !limit || limit.resetAt <= now
      ? { count: 1, resetAt: now + 10 * 60 * 1000 }
      : { count: limit.count + 1, resetAt: limit.resetAt });

    const model = getGeminiModel();
    if (!/^[a-zA-Z0-9._-]{1,128}$/.test(model)) {
      return res.status(503).json({ error: `GEMINI_MODEL is invalid. Set it to a model code such as ${DEFAULT_GEMINI_MODEL} and restart.` });
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    let aiResponse;
    try {
      aiResponse = await fetchBounded(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `You are Herox dashboard documentation help. ${modes[mode]} Answer using only the supplied product documentation and general safe configuration guidance. Do not claim to change bot settings. Never ask for tokens, passwords, API keys, or verification codes. If the docs do not answer, say so.`,
            }],
          },
          contents: [{ parts: [{ text: `${dashboardDocumentation}\n\nAdministrator question:\n${prompt}` }] }],
          generationConfig: { maxOutputTokens: 700, temperature: 0.3 },
        }),
      }, 20_000, 1_048_576);
    } catch (error) {
      console.error('[DASHBOARD] Gemini docs request failed:', error.message);
      return res.status(502).json({ error: 'The AI provider could not be reached. Check the network and dashboard logs.' });
    }
    if (!aiResponse.ok) {
      console.error('[DASHBOARD] Gemini docs request failed with status and model:', aiResponse.status, model);
      const providerErrors = {
        400: 'Gemini rejected the request. Check the configured model and request settings.',
        401: 'Gemini rejected the API key. Check that the key is valid and enabled for the Gemini API.',
        403: 'Gemini denied access. Check the API key permissions and project access.',
        404: `Gemini model "${model}" was not found or is unavailable. Set GEMINI_MODEL to an available model, such as ${DEFAULT_GEMINI_MODEL}, and restart.`,
        429: 'Gemini quota or rate limit was reached. Check the project quota and billing settings.',
      };
      return res.status(502).json({
        error: providerErrors[aiResponse.status] || 'Gemini could not answer. Check the provider status and dashboard logs.',
      });
    }
    let result;
    try {
      result = await aiResponse.json();
    } catch (error) {
      console.error('[DASHBOARD] Gemini docs response was not valid JSON:', error.message);
      return res.status(502).json({ error: 'The AI provider returned an invalid response.' });
    }
    const answer = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || '')
      .join('\n')
      .trim();
    if (!answer) return res.status(502).json({ error: 'The AI provider returned no answer.' });
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'admin.ai.docs.asked', null, { model, mode });
    res.json({ answer, model, mode });
  });

  app.get('/api/admin/users', requireAuth, requireGlobalAdmin, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const requestedPage = Number.parseInt(req.query.page, 10);
    const pageSize = 50;
    const countSql = search
      ? `SELECT COUNT(*) AS count FROM users
         WHERE instr(lower(username), lower(?)) > 0
         OR instr(lower(COALESCE(email, '')), lower(?)) > 0
         OR instr(discord_id, ?) > 0`
      : 'SELECT COUNT(*) AS count FROM users';
    const countParams = search ? [search, search, search] : [];
    const total = db.prepare(countSql).get(...countParams).count;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Number.isInteger(requestedPage) ? Math.min(Math.max(requestedPage, 1), totalPages) : 1;
    const where = search
      ? `WHERE instr(lower(username), lower(?)) > 0
         OR instr(lower(COALESCE(email, '')), lower(?)) > 0
         OR instr(discord_id, ?) > 0`
      : '';
    const users = db.prepare(`
      SELECT users.discord_id, users.username, users.avatar, users.email, users.created_at, users.last_login_at,
        (SELECT COUNT(*) FROM sessions
         WHERE sessions.discord_id = users.discord_id AND sessions.expires_at > ?) AS active_sessions
      FROM users ${where}
      ORDER BY users.last_login_at DESC, users.created_at DESC
      LIMIT ? OFFSET ?
    `).all(Date.now(), ...countParams, pageSize, (page - 1) * pageSize);
    res.json({ users, search, page, pageSize, total, totalPages });
  });

  app.get('/api/admin/servers', requireAuth, requireGlobalAdmin, (req, res) => {
    const guilds = [...client.guilds.cache.values()].map(guild => ({
      id: guild.id,
      name: guild.name,
      ownerId: guild.ownerId,
      memberCount: guild.memberCount,
      icon: guild.iconURL({ size: 128 }),
    })).sort((a, b) => a.name.localeCompare(b.name));
    res.json({ guilds });
  });

  app.get('/api/admin/media-galleries', requireAuth, requireGlobalAdmin, (req, res) => {
    res.json({
      galleries: mediaGalleryStore.listGalleries(),
      commands: listCommands(client).map(({ name, description }) => ({ name, description })),
    });
  });

  app.post('/api/admin/media-galleries', requireAuth, requireCsrf, requireGlobalAdmin, (req, res) => {
    const commandName = typeof req.body?.command === 'string' ? req.body.command.toLowerCase() : '';
    const command = listCommands(client).find(item => item.name === commandName);
    if (!command) return res.status(400).json({ error: 'Choose a valid command for this gallery.' });
    const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    if (!label || label.length > 80) return res.status(400).json({ error: 'Gallery name must be between 1 and 80 characters.' });
    const parsedUrls = validateMediaUrls(req.body?.urls);
    if (parsedUrls.error || !parsedUrls.urls.length) return res.status(400).json({ error: parsedUrls.error || 'Add at least one image URL.' });
    const mode = req.body?.mode;
    if (!['append', 'replace'].includes(mode)) return res.status(400).json({ error: 'Choose append or replace behavior.' });
    if (mode === 'replace' && mediaGalleryStore.listGalleries().some(gallery => (
      gallery.custom && gallery.command === command.name && gallery.enabled && gallery.mode === 'replace'
    ))) {
      return res.status(409).json({ error: 'This command already has a replace gallery. Edit that gallery or choose append.' });
    }

    const id = mediaGalleryStore.addCustomGallery({
      command: command.name,
      label,
      urls: parsedUrls.urls,
      mode,
    });
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'admin.media_gallery.created', null, { command: command.name, galleryId: id });
    res.status(201).json({ ok: true, id });
  });

  app.patch('/api/admin/media-galleries/:id', requireAuth, requireCsrf, requireGlobalAdmin, (req, res) => {
    const gallery = mediaGalleryStore.listGalleries().find(item => item.id === req.params.id);
    if (!gallery) return res.status(404).json({ error: 'Gallery not found.' });
    if (typeof req.body?.enabled !== 'boolean') return res.status(400).json({ error: 'Choose whether this gallery is enabled.' });
    const parsedUrls = validateMediaUrls(req.body?.urls);
    if (parsedUrls.error) return res.status(400).json({ error: parsedUrls.error });
    if (req.body.enabled && !parsedUrls.urls.length) return res.status(400).json({ error: 'Add an image URL or restore the original gallery.' });

    const patch = { enabled: req.body.enabled, urls: parsedUrls.urls };
    if (gallery.custom) {
      const mode = req.body?.mode;
      if (!['append', 'replace'].includes(mode)) return res.status(400).json({ error: 'Choose append or replace behavior.' });
      if (req.body.enabled && mode === 'replace' && mediaGalleryStore.listGalleries().some(item => (
        item.custom && item.id !== gallery.id && item.command === gallery.command && item.enabled && item.mode === 'replace'
      ))) {
        return res.status(409).json({ error: 'This command already has a replace gallery. Edit that gallery or choose append.' });
      }
      patch.mode = mode;
      if (!mediaGalleryStore.updateCustomGallery(gallery.id, patch)) return res.status(404).json({ error: 'Gallery not found.' });
    } else {
      mediaGalleryStore.saveOverride(gallery.id, patch);
    }
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, req.body.enabled ? 'admin.media_gallery.updated' : 'admin.media_gallery.removed', null, {
      galleryId: gallery.id,
      command: gallery.command || null,
    });
    res.json({ ok: true });
  });

  app.delete('/api/admin/media-galleries/:id', requireAuth, requireCsrf, requireGlobalAdmin, (req, res) => {
    const gallery = mediaGalleryStore.listGalleries().find(item => item.id === req.params.id);
    if (!gallery) return res.status(404).json({ error: 'Gallery not found.' });
    if (gallery.custom) mediaGalleryStore.removeCustomGallery(gallery.id);
    else mediaGalleryStore.resetOverride(gallery.id);
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, gallery.custom ? 'admin.media_gallery.deleted' : 'admin.media_gallery.restored', null, {
      galleryId: gallery.id,
      command: gallery.command || null,
    });
    res.json({ ok: true });
  });

  app.get('/api/admin/command-styles', requireAuth, requireGlobalAdmin, (req, res) => {
    const commands = listCommands(client);
    const styles = Object.fromEntries(commands.map(command => [command.name, commandStyleStore.get(command.name)]));
    res.json({ commands, styles });
  });

  app.patch('/api/admin/command-styles', requireAuth, requireCsrf, requireGlobalAdmin, (req, res) => {
    const commandName = typeof req.body?.commandName === 'string' ? req.body.commandName.toLowerCase() : '';
    const command = listCommands(client).find(item => item.name === commandName);
    if (!command) return res.status(404).json({ error: 'Choose a valid command.' });

    const style = req.body?.style;
    if (!style || typeof style !== 'object' || Array.isArray(style)) {
      return res.status(400).json({ error: 'Provide command appearance settings.' });
    }
    const { titleTemplate = '', bodyTemplate = '', replacements = [], fontStyle = 'native' } = style;
    if (typeof titleTemplate !== 'string' || titleTemplate.length > 1000
      || typeof bodyTemplate !== 'string' || bodyTemplate.length > 2000) {
      return res.status(400).json({ error: 'Title templates must be 1,000 characters or fewer and body templates 2,000 or fewer.' });
    }
    if (!Array.isArray(replacements) || replacements.length > 20 || replacements.some(item => (
      !item || typeof item !== 'object' || Array.isArray(item)
      || typeof item.find !== 'string' || !item.find.trim() || item.find.length > 200
      || typeof item.replace !== 'string' || item.replace.length > 500
    ))) {
      return res.status(400).json({ error: 'Add up to 20 text replacements with non-empty find text (200 characters max) and replacement text (500 characters max).' });
    }
    if (!['native', 'bold', 'italic', 'monospace', 'doubleStruck'].includes(fontStyle)) {
      return res.status(400).json({ error: 'Choose a supported text style.' });
    }

    const normalized = {
      titleTemplate,
      bodyTemplate,
      replacements: replacements.map(({ find, replace }) => ({ find: find.trim(), replace })),
      fontStyle,
    };
    if (normalized.titleTemplate || normalized.bodyTemplate || normalized.replacements.length || normalized.fontStyle !== 'native') {
      commandStyleStore.set(command.name, normalized);
    } else {
      commandStyleStore.remove(command.name);
    }
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'admin.command.appearance.updated', null, { command: command.name });
    res.json({ ok: true, style: normalized });
  });

  app.get('/api/admin/emojis', requireAuth, requireGlobalAdmin, async (req, res) => {
    const requiredEmojis = getRequiredEmojis();
    const batchSize = 30;
    const guilds = await mapLimit([...client.guilds.cache.values()], 5, async guild => {
      const member = guild.members.cache.get(req.dashboardUser.discord_id)
        || await guild.members.fetch(req.dashboardUser.discord_id).catch(() => null);
      if (!member?.permissions.has(PermissionFlagsBits.Administrator)) return null;

      const botMember = guild.members.me || await guild.members.fetch(client.user.id).catch(() => null);
      const canManageExpressions = Boolean(botMember?.permissions.has(PermissionFlagsBits.ManageGuildExpressions));
      const existing = await guild.emojis.fetch();
      const names = new Set([...existing.values()].map(emoji => emoji.name.toLowerCase()));
      const missingCount = requiredEmojis.filter(emoji => !names.has(emoji.name.toLowerCase())).length;
      return {
        id: guild.id,
        name: guild.name,
        icon: guild.iconURL({ size: 128 }),
        missingCount,
        installedCount: requiredEmojis.length - missingCount,
        serverEmojiCount: existing.size,
        canManageExpressions,
      };
    });
    res.json({
      requiredCount: requiredEmojis.length,
      batchSize,
      batchCount: Math.ceil(requiredEmojis.length / batchSize),
      guilds: guilds.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)),
    });
  });

  app.post('/api/admin/emojis/clone', requireAuth, requireCsrf, requireGlobalAdmin, async (req, res) => {
    const targetGuildId = typeof req.body?.targetGuildId === 'string' ? req.body.targetGuildId : '';
    const batch = Number(req.body?.batch);
    const requiredEmojis = getRequiredEmojis();
    const batchSize = 30;
    const batchResult = selectEmojiBatch(requiredEmojis, batch, batchSize);
    if (!batchResult) {
      const batchCount = Math.ceil(requiredEmojis.length / batchSize);
      return res.status(400).json({ error: `Choose an emoji batch from 1 to ${batchCount}.` });
    }
    const targetGuild = await getAdminGuild(targetGuildId, req.dashboardUser.discord_id);
    if (!targetGuild) {
      return res.status(403).json({ error: 'You need Administrator permission in the target server, and the bot must be present there.' });
    }

    const botMember = targetGuild.members.me || await targetGuild.members.fetch(client.user.id).catch(() => null);
    if (!botMember?.permissions.has(PermissionFlagsBits.ManageGuildExpressions)) {
      return res.status(403).json({ error: 'Herox needs Manage Expressions permission in the target server.' });
    }

    const existing = await targetGuild.emojis.fetch();
    const byName = new Map([...existing.values()].map(emoji => [emoji.name.toLowerCase(), emoji]));
    const result = { copied: [], skipped: [], failed: [] };
    const mappings = { ...emojiStore.getMappings(targetGuild.id) };
    const { items: batchEmojis, batchCount, firstIndex, lastIndex } = batchResult;
    for (const emoji of batchEmojis) delete mappings[emoji.name];

    for (const emoji of batchEmojis) {
      let targetEmoji = byName.get(emoji.name.toLowerCase());
      if (targetEmoji) {
        result.skipped.push(emoji.name);
      } else {
        try {
          const extension = emoji.animated ? 'gif' : 'png';
          const imageUrl = `https://cdn.discordapp.com/emojis/${emoji.id}.${extension}?size=96&quality=lossless`;
          const imageResponse = await fetchBounded(imageUrl, {}, 10_000, 256 * 1024);
          if (!imageResponse.ok) throw new Error('image_unavailable');
          if (!imageResponse.buffer.length || imageResponse.buffer.length > 256 * 1024) throw new Error('image_too_large');
          targetEmoji = await targetGuild.emojis.create({ attachment: imageResponse.buffer, name: emoji.name });
          byName.set(emoji.name.toLowerCase(), targetEmoji);
          result.copied.push(emoji.name);
        } catch (error) {
          console.error(`[DASHBOARD] Could not install required emoji ${emoji.name}:`, error.message);
          result.failed.push({
            name: emoji.name,
            reason: error.message === 'image_too_large' ? 'image_too_large' : 'discord_or_image_error',
          });
          continue;
        }
      }

      const prefix = targetEmoji.animated ? '<a' : '<';
      mappings[emoji.name] = `${prefix}:${targetEmoji.name}:${targetEmoji.id}>`;
    }

    emojiStore.replaceMappings(targetGuild.id, mappings);
    writeAudit(db, req.dashboardUser.discord_id, req.dashboardUser.username, 'admin.guild.emojis.installed', targetGuild.id, {
      batch,
      batchSize: batchEmojis.length,
      copied: result.copied.length,
      skipped: result.skipped.length,
      failed: result.failed.length,
    });
    res.json({ ...result, batch, batchCount, firstIndex, lastIndex });
  });

  app.get('/api/admin/audit', requireAuth, requireGlobalAdmin, (req, res) => {
    const logs = db.prepare(`
      SELECT id, actor_id, actor_name, action, guild_id, details, created_at
      FROM audit_logs ORDER BY id DESC LIMIT 200
    `).all();
    res.json({ logs: logs.map(parseAuditRow) });
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Dashboard API route not found.' }));
  app.use(express.static(path.resolve(__dirname, 'public'), {
    index: 'index.html',
    fallthrough: true,
    setHeaders(res, filePath) {
      const extension = path.extname(filePath).toLowerCase();
      res.setHeader('Cache-Control', ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.woff', '.woff2', '.ttf'].includes(extension)
        ? 'public, max-age=86400'
        : 'no-cache');
    },
  }));
  app.get(/.*/, (req, res, next) => {
    if (req.path.startsWith('/api/') || path.extname(req.path)) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(path.resolve(__dirname, 'public', 'index.html'));
  });
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Dashboard API route not found.' });
    res.status(404).type('text/plain').send('Not found');
  });
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status >= 500) console.error('[DASHBOARD] Request failed:', error);
    res.status(status).json({
      error: status < 500 ? error.message : 'Dashboard request failed. Check the bot logs for details.',
    });
  });

  const port = Number(process.env.DASHBOARD_PORT || 3000);
  const host = process.env.DASHBOARD_HOST || '127.0.0.1';
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('[DASHBOARD] DASHBOARD_PORT must be a valid TCP port.');
  let cleanupTimer;
  let server;
  try {
    server = await new Promise((resolve, reject) => {
      const listener = app.listen(port, host, () => {
        console.log(`[DASHBOARD] Listening at ${baseUrl.origin} (bound to ${host}:${port}).`);
        resolve(listener);
      });
      listener.once('error', reject);
    });
  } catch (error) {
    db.close();
    throw error;
  }
  server.on('error', error => console.error('[DASHBOARD] Server error:', error.message));
  server.on('close', () => {
    clearInterval(cleanupTimer);
    db.close();
  });
  cleanupTimer = setInterval(() => {
    const now = Date.now();
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    db.prepare('DELETE FROM pending_oauth WHERE expires_at <= ?').run(now);
    db.prepare('DELETE FROM otp_challenges WHERE expires_at <= ?').run(now);
    db.prepare('DELETE FROM audit_logs WHERE created_at <= ?').run(now - AUDIT_RETENTION_MS);
    db.prepare('DELETE FROM audit_logs WHERE id NOT IN (SELECT id FROM audit_logs ORDER BY id DESC LIMIT 100000)').run();
  }, 60 * 60 * 1000);
  cleanupTimer.unref();

  const auditCommand = (actor, guild, command) => {
    if (!actor || actor.bot || !guild) return;
    writeAudit(db, actor.id, actor.globalName || actor.username, 'command.used', guild.id, { command });
  };
  client.on('messageCreate', message => {
    if (message.author.bot || !message.guild) return;
    const prefix = accessStore.getPrefix();
    if (!message.content.toLowerCase().startsWith(prefix.toLowerCase())) return;
    const rest = message.content.slice(prefix.length);
    if (rest && !/^\s/.test(rest)) return;
    const commandName = rest.trim().split(/\s+/)[0]?.toLowerCase();
    if (commandName) auditCommand(message.author, message.guild, commandName);
  });
  client.on('interactionCreate', interaction => {
    if (interaction.isChatInputCommand() && interaction.guild) {
      auditCommand(interaction.user, interaction.guild, `/${interaction.commandName}`);
    }
  });

  return server;
}

async function mapLimit(items, concurrency, mapper) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await mapper(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

async function fetchBounded(url, options = {}, timeout = 10_000, maxBytes = 1_048_576) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const buffer = await readBoundedBody(response, maxBytes);
    return {
      ok: response.ok,
      status: response.status,
      buffer,
      json: async () => JSON.parse(buffer.toString('utf8')),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function readBoundedBody(response, maxBytes) {
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error('Remote response exceeded the size limit.');
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  } finally {
    reader.releaseLock();
  }
}

function decodeImageDataUrl(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_PROFILE_IMAGE_BYTES * 4 / 3) + 128) {
    return { error: 'Choose an image smaller than 4 MB.' };
  }
  const match = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) {
    return { error: 'Use a PNG, JPEG, GIF, or WebP image.' };
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > MAX_PROFILE_IMAGE_BYTES) return { error: 'Choose an image smaller than 4 MB.' };
  const signatures = {
    'image/png': buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    'image/jpeg': buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
    'image/gif': buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6)),
    'image/webp': buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP',
  };
  if (!signatures[match[1]]) return { error: 'The image contents do not match its file type.' };
  return { buffer };
}

function getGeminiModel() {
  const configuredModel = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return configuredModel.replace(/^models\//i, '');
}

async function validateSetting(guild, value, schema) {
  if (schema.kind === 'boolean') {
    return typeof value === 'boolean' ? { value } : { error: 'must be true or false.' };
  }
  if (schema.kind === 'string') {
    return typeof value === 'string' && value.trim().length > 0 && value.length <= schema.maxLength
      ? { value: value.trim() }
      : { error: `must be a non-empty string of at most ${schema.maxLength} characters.` };
  }
  if (schema.kind === 'color') {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
      ? { value: value.toUpperCase() }
      : { error: 'must be a six-digit hex color.' };
  }
  if (schema.kind === 'number') {
    return Number.isInteger(value) && value >= schema.min && value <= schema.max
      ? { value }
      : { error: `must be a whole number between ${schema.min} and ${schema.max}.` };
  }
  if (schema.kind === 'channel') {
    if (value === null || value === '') return { value: null };
    const id = typeof value === 'string' ? value.replace(/[<#>]/g, '').trim() : '';
    if (!discordIdPattern.test(id)) return { error: 'must be a valid channel ID.' };
    const channel = guild.channels.cache.get(id) || await guild.channels.fetch(id).catch(() => null);
    const channelTypes = Array.isArray(schema.type) ? schema.type : [schema.type];
    return channel && channelTypes.includes(channel.type)
      ? { value: channel.id }
      : { error: 'must refer to an existing channel of the required type.' };
  }
  if (schema.kind === 'modLogs') {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > LOG_ACTIONS.size) {
      return { error: 'must be an object containing valid moderation log actions and channel IDs.' };
    }
    const channels = {};
    for (const [action, channelId] of Object.entries(value)) {
      if (!LOG_ACTIONS.has(action)) return { error: `contains an unsupported log action: ${action}.` };
      if (channelId === null || channelId === '') {
        channels[action] = null;
        continue;
      }
      const id = typeof channelId === 'string' ? channelId.replace(/[<#>]/g, '').trim() : '';
      if (!discordIdPattern.test(id)) return { error: `contains an invalid channel ID for ${action}.` };
      const channel = guild.channels.cache.get(id) || await guild.channels.fetch(id).catch(() => null);
      if (!channel || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) {
        return { error: `${action} must point to an existing text channel.` };
      }
      channels[action] = channel.id;
    }
    return { value: channels };
  }
  if (schema.kind === 'role') {
    if (value === null || value === '') return { value: null };
    const id = typeof value === 'string' ? value.replace(/[<@&>]/g, '').trim() : '';
    return guild.roles.cache.has(id) ? { value: id } : { error: 'must refer to an existing role.' };
  }
  if (!Array.isArray(value) || value.length > 100 || value.some(id => typeof id !== 'string' || !discordIdPattern.test(id))) {
    return { error: 'must be a list of at most 100 valid Discord IDs.' };
  }
  for (const id of value) {
    const exists = schema.kind === 'roles'
      ? guild.roles.cache.has(id)
      : Boolean(await guild.members.fetch(id).catch(() => null));
    if (!exists) return { error: `contains an unknown ${schema.kind === 'roles' ? 'role' : 'member'} ID.` };
  }
  return { value: [...new Set(value)] };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function serializeAuditDetails(details) {
  const serialized = JSON.stringify(details);
  return serialized.length <= 2000 ? serialized : JSON.stringify({ truncated: true });
}

function hashOtp(code, secret) {
  return crypto.createHmac('sha256', secret).update(code).digest('hex');
}

function readCookie(req, name) {
  const cookieHeader = req.headers.cookie || '';
  try {
    for (const item of cookieHeader.split(';')) {
      const [key, ...valueParts] = item.trim().split('=');
      if (key === name) return decodeURIComponent(valueParts.join('='));
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isValidEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function parseAuditRow(row) {
  let details = {};
  try {
    details = JSON.parse(row.details);
  } catch (error) {
    console.error('[DASHBOARD] Invalid stored audit details:', error.message);
  }
  return { ...row, details };
}
