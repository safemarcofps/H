'use strict';

const defaultPrefix = () => (process.env.DEFAULT_PREFIX || process.env.PREFIX || '').trim() || '&';

module.exports = { defaultPrefix };
