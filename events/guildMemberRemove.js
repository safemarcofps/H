'use strict';

const { Events } = require('discord.js');
const modLogger = require('../lib/modLogger');
const { updateCounterMessage } = require('../lib/counterStore');

module.exports = {
	name: Events.GuildMemberRemove,
	async execute(member) {
		if (!member.guild) return;

		await updateCounterMessage(member.guild).catch((error) => {
			console.error('[guildMemberRemove] counter update failed:', error);
		});
		if (member.user?.bot) return;

		await modLogger.log(member.guild, 'leave', {
			target: member,
			moderator: member.user,
		});
	},
};

