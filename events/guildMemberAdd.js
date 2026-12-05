'use strict';

const { Events, PermissionFlagsBits, MessageFlags } = require('discord.js');
const autoroleStore = require('../lib/autoroleStore');
const unverifiedStore = require('../lib/unverifiedStore');
const security = require('../lib/securityStore');
const extras = require('../lib/extras');
const modLogStore = require('../lib/modLogStore');
const db = require('../lib/db');
const { buildContainer } = require('../lib/v2');
const modLogger = require('../lib/modLogger');
const { buildJoinCard, ACCENT_WHITE } = require('../commands/invites/jointracker');
const { updateCounterMessage } = require('../lib/counterStore');

async function fetchInvitesSafe(guild) {
  try { return await guild.invites.fetch(); } catch { return null; }
}

async function pickJointrackLogChannel(guild) {
  const explicit = extras.getJointrackLog(guild.id);
  if (explicit) {
    const ch = guild.channels.cache.get(explicit) || await guild.channels.fetch(explicit).catch(() => null);
    if (ch && ch.isTextBased && ch.isTextBased()) return ch;
  }

  const candidate = guild.channels.cache.find(
    c => c && c.isTextBased && c.isTextBased() && typeof c.name === 'string' &&
         ['jointrack-logs', 'jointracker-logs', 'join-logs'].includes(c.name.toLowerCase()),
  );
  if (candidate) {
    const me = guild.members.me;
    const perms = me ? candidate.permissionsFor(me) : null;
    if (!perms || (perms.has('SendMessages') && perms.has('ViewChannel'))) return candidate;
  }
  return null;
}

async function postJointrackerLog(member) {
  try {
    const ch = await pickJointrackLogChannel(member.guild);
    if (!ch) return;
    const verify = (() => {
      const raw = db.getData();
      return (raw.verifications && raw.verifications[member.guild.id] && raw.verifications[member.guild.id][member.id]) || null;
    })();
    const card = buildJoinCard({
      user: member.user,
      member,
      verify,
      guildName: member.guild.name,
      accent: ACCENT_WHITE,
    });
    await ch.send({
      components: [card],
      flags: [MessageFlags.IsComponentsV2],
      allowedMentions: { parse: [] },
    }).catch(() => {});
  } catch (e) {
    console.error('[jointrackLog error]', e);
  }
}

async function pickInviteLogChannel(guild) {

  const explicit = extras.getInviteLog(guild.id);
  if (explicit) {
    const ch = guild.channels.cache.get(explicit) || await guild.channels.fetch(explicit).catch(() => null);
    if (ch && ch.isTextBased && ch.isTextBased()) return ch;
  }
  const wantedNames = ['invite-logs', 'invites-log', 'invitelog', 'invitelogs', 'join-logs', 'joins', 'mod-logs', 'logs'];
  const candidate = guild.channels.cache.find(
    c => c && c.isTextBased && c.isTextBased() && typeof c.name === 'string' &&
         wantedNames.includes(c.name.toLowerCase()),
  );
  if (candidate) {
    const me = guild.members.me;
    const perms = me ? candidate.permissionsFor(me) : null;
    if (!perms || (perms.has('SendMessages') && perms.has('ViewChannel'))) return candidate;
  }
  return null;
}

async function trackInviteAndPostJoin(member) {
  try {
    const guild = member.guild;

    const oldSnap = extras.getInviteSnapshot(guild.id) || {};
    const liveInvites = await fetchInvitesSafe(guild);

    let usedInvite = null;
    if (liveInvites) {
      liveInvites.forEach(inv => {
        const prev = oldSnap[inv.code];
        const prevUses = prev ? (prev.uses || 0) : 0;
        if ((inv.uses || 0) > prevUses) usedInvite = inv;
        extras.setInviteSnapshot(guild.id, inv.code, { uses: inv.uses || 0, inviter: inv.inviter?.id || null });
      });

      if (!usedInvite) {
        try {
          const vanity = await guild.fetchVanityData().catch(() => null);
          if (vanity && vanity.uses) {
            const prev = oldSnap['__vanity__'];
            if (!prev || vanity.uses > (prev.uses || 0)) {
              usedInvite = { code: vanity.code || 'vanity', inviter: null, uses: vanity.uses };
              extras.setInviteSnapshot(guild.id, '__vanity__', { uses: vanity.uses, inviter: null });
            }
          }
        } catch {}
      }
    }

    if (usedInvite && usedInvite.inviter && usedInvite.inviter.id) {
      extras.bumpInvite(guild.id, usedInvite.inviter.id);
    }

    if (usedInvite) {
      const inviterId = usedInvite.inviter && usedInvite.inviter.id ? usedInvite.inviter.id : null;
      const total = inviterId ? extras.getInviteCount(guild.id, inviterId) : 0;
      const maxUses = usedInvite.maxUses ?? 0;
      const inviteLimit = maxUses > 0 ? `${maxUses}` : 'Unlimited';

      await modLogger.log(guild, 'invite', {
        target: member,
        moderator: usedInvite.inviter || null,
        extra: {
          'Invite Code': `\`${usedInvite.code}\``,
          'Invited By': inviterId ? `<@${inviterId}>` : '`unknown / vanity`',
          'Invite Limit': inviteLimit,
          'Inviter Total': total,
        },
      });
    } else {
      await modLogger.log(guild, 'invite', {
        target: member,
        moderator: null,
        extra: {
          'Invited By': '`unknown` _(no invite snapshot diff detected — missing audit/invite permissions or bot just started)_',
        },
      });
    }
  } catch (e) {
    console.error('[trackInvite error]', e);
  }
}

async function enforceAntibots(member) {
 if (!member.user.bot) return false;
 const cfg = security.getGuildConfig(member.guild.id);
 if (!cfg.antibots) return false;
 const me = member.guild.members.me;
 if (!me || !me.permissions.has(PermissionFlagsBits.KickMembers)) return false;
 if (!member.kickable) return false;
 try {
   await member.kick('Security · antibots is enabled (no new bots allowed)');
   return true;
 } catch (e) {
   console.error('[antibots] kick failed:', e.message);
   return false;
 }
}

async function assignAutorole(member) {
  if (member.user.bot) return;
  const roleIds = autoroleStore.getForGuild(member.guild.id);
  if (!roleIds.length) return;
  if (member.pending) return;
  try {
    const me = member.guild.members.me || await member.guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) return;
    for (const roleId of roleIds) {
      try {
        const role = await member.guild.roles.fetch(roleId).catch(() => null);
        if (!role) continue;
        if (role.position >= me.roles.highest.position) continue;
        if (member.roles.cache.has(role.id)) continue;
        await member.roles.add(role, 'Autorole on join');
      } catch (e) {
        console.error(`[autorole] Failed role ${roleId} for ${member.user.tag}:`, e.message);
      }
    }
  } catch (e) {
    console.error(`[autorole] Failed for ${member.user.tag}:`, e.message);
  }
}

async function assignUnverifiedRole(member) {
  if (member.user.bot) return;
  const roleIds = unverifiedStore.getForGuild(member.guild.id);
  if (!roleIds.length) return;
  if (member.pending) return;
  try {
    const me = member.guild.members.me || await member.guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) return;
    for (const roleId of roleIds) {
      try {
        const role = await member.guild.roles.fetch(roleId).catch(() => null);
        if (!role) continue;
        if (role.position >= me.roles.highest.position) continue;
        if (member.roles.cache.has(role.id)) continue;
        await member.roles.add(role, 'Unverified role on join');
      } catch (e) {
        console.error(`[unverified] Failed role ${roleId} for ${member.user.tag}:`, e.message);
      }
    }
  } catch (e) {
    console.error(`[unverified] Failed for ${member.user.tag}:`, e.message);
  }
}

module.exports = [
 {
   name: Events.GuildMemberAdd,
   async execute(member) {
     if (await enforceAntibots(member)) {
       await updateCounterMessage(member.guild);
       return;
     }
     await assignAutorole(member);
     await assignUnverifiedRole(member);
     await modLogger.log(member.guild, 'join', {
       target: member,
       moderator: member.user,
       mentionEveryone: member.user.bot,
     });
     await trackInviteAndPostJoin(member);
     await postJointrackerLog(member);
     await updateCounterMessage(member.guild);
   },
 },
 {
   name: Events.GuildMemberUpdate,
   async execute(oldMember, newMember) {
     if (oldMember.pending && !newMember.pending) {
       await assignAutorole(newMember);
       await assignUnverifiedRole(newMember);
     }
   },
 },
];
