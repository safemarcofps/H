'use strict';

const security = require('./securityStore');
const access = require('./accessStore');
const { punish } = require('./punishment');

const URL_RE = /\b(?:https?:\/\/|www\.)\S+|\b(?:discord\.gg|discord\.com\/invite)\/\S+/i;
const INVITE_RE = /\b(?:discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/[A-Za-z0-9-]+/i;

const SLUR_WORDS = [
 'nigger', 'nigga', 'faggot', 'tranny', 'retard', 'kike', 'chink',
 'spic', 'kys', 'kill yourself',
];
const SLUR_RE = new RegExp(`\\b(${SLUR_WORDS.map(w => w.replace(/ /g, '\\s+')).join('|')})\\b`, 'i');

const recentByUser = new Map();
const SPAM_WINDOW_MS = 5000;
const SPAM_THRESHOLD = 5;

function pushAndCountRecent(userId) {
 const now = Date.now();
 const arr = (recentByUser.get(userId) || []).filter(t => now - t < SPAM_WINDOW_MS);
 arr.push(now);
 recentByUser.set(userId, arr);
 return arr.length;
}

function isMostlyCaps(text) {
 const letters = text.replace(/[^A-Za-z]/g, '');
 if (letters.length < 10) return false;
 const upper = letters.replace(/[^A-Z]/g, '').length;
 return upper / letters.length >= 0.7;
}

const MASS_MENTION_THRESHOLD = 5;

async function scan(message) {
 if (!message.guild) return false;
 if (message.author.bot) return false;
 if (!message.member) return false;

 const cfg = security.getGuildConfig(message.guild.id);
 if (!cfg.antilinks && !cfg.antiabuse) {

 if (security.isBlacklisted(message.author.id)) {
 await punish(message, { module: 'sec_blacklist', reason: 'User is on the security blacklist' });
 return true;
 }
 return false;
 }

 if (access.isOwner(message.author.id)) return false;
 if (security.isWhitelisted(message.author.id)) return false;

 if (security.isBlacklisted(message.author.id)) {
 await punish(message, { module: 'sec_blacklist', reason: 'User is on the security blacklist' });
 return true;
 }

 const content = message.content || '';

 if (cfg.antilinks && INVITE_RE.test(content)) {
 await punish(message, { module: 'antilinks', reason: 'Posted a Discord server invite' });
 return true;
 }

 if (cfg.antiabuse) {

 const totalMentions =
 new Set([...message.mentions.users.keys()]).size +
 new Set([...message.mentions.roles.keys()]).size +
 (message.mentions.everyone ? 1 : 0);
 if (totalMentions >= MASS_MENTION_THRESHOLD) {
 await punish(message, { module: 'antiabuse', reason: `Mass mention (${totalMentions} targets)` });
 return true;
 }

 if (SLUR_RE.test(content)) {
 await punish(message, { module: 'antiabuse', reason: 'Slur / hate speech detected' });
 return true;
 }

 if (isMostlyCaps(content)) {
 await punish(message, { module: 'antiabuse', reason: 'Excessive uppercase (caps spam)' });
 return true;
 }

 const count = pushAndCountRecent(message.author.id);
 if (count >= SPAM_THRESHOLD) {
 recentByUser.set(message.author.id, []);
 await punish(message, { module: 'antiabuse', reason: `Spam (${count} msgs in ${SPAM_WINDOW_MS/1000}s)` });
 return true;
 }
 }

 return false;
}

module.exports = { scan };
