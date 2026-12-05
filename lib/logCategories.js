'use strict';

const LOG_CATEGORIES = {
  roles: {
    label: 'Roles',
    actions: ['rolecreate', 'roledelete', 'roleupdate', 'addrole', 'removerole'],
  },
  moderation: {
    label: 'Moderation',
    actions: [
      'apply', 'ban', 'unban', 'kick', 'timeout', 'jail', 'unjail', 'untimeout',
      'addemoji', 'removeemoji', 'addsticker', 'removesticker', 'addsoundboard', 'removesoundboard',
    ],
  },
  messages: {
    label: 'Messages',
    actions: ['delete', 'edit', 'clear'],
  },
  automod: {
    label: 'AutoMod',
    actions: ['serverupdate', 'servername', 'serveravatar', 'serverbanner', 'serverdescription'],
  },
  channels: {
    label: 'Channels',
    actions: ['channelcreate', 'channeldelete', 'channelupdate', 'lock', 'unlock', 'channelperms', 'hide', 'unhide'],
  },
  members: {
    label: 'Members',
    actions: ['join', 'leave', 'move', 'voicemove', 'voicedisconnect', 'mute', 'unmute', 'deafen', 'undeafen', 'warn', 'unwarn', 'nick', 'memberupdate', 'ticket'],
  },
  invites: {
    label: 'Invites',
    actions: ['memberinvited', 'invitecreate', 'invite'],
  },
};

module.exports = { LOG_CATEGORIES };
