'use strict';
const { Events } = require('discord.js');
const extras = require('../lib/extras');

async function snapshotGuild(guild) {
  try {
    const invites = await guild.invites.fetch();
    invites.forEach(inv => {
      extras.setInviteSnapshot(guild.id, inv.code, {
        uses: inv.uses || 0,
        inviter: inv.inviter?.id || null,
      });
    });
  } catch {  }
}

module.exports = [
  {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
      for (const [, g] of client.guilds.cache) {
        snapshotGuild(g);
      }
    },
  },
  {
    name: Events.InviteCreate,
    async execute(invite) {
      if (!invite.guild) return;
      extras.setInviteSnapshot(invite.guild.id, invite.code, {
        uses: invite.uses || 0,
        inviter: invite.inviter?.id || null,
      });
    },
  },
  {
    name: Events.InviteDelete,
    async execute(invite) {
      if (!invite.guild) return;
      extras.deleteInviteSnapshot(invite.guild.id, invite.code);
    },
  },
];
