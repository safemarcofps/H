'use strict';

const giveaway = require('../giveaway/giveaway');

module.exports = {
  name: 'reroll',
  description: 'Choose another winner for an ended giveaway. Usage: +reroll <giveaway_message_id>',
  async execute(message, args) {
    return giveaway.reroll(message, args);
  },
};