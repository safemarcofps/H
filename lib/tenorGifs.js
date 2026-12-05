'use strict';

// NOTE: Google fully shut down the public Tenor API on June 30, 2026 —
// every g.tenor.com / api.tenor.com endpoint now returns errors, which is
// why the fun commands (hug, slap, kiss, cry, marry, dance) stopped
// getting gifs. This module now pulls from the Giphy API instead.
//
// The default key below is Giphy's public beta key (rate-limited, shared
// by everyone using it). For production use, get your own free key at
// https://developers.giphy.com/ and set GIPHY_API_KEY in your .env file.
const GIPHY_KEY = process.env.GIPHY_API_KEY || 'dc6zaTOxFJmzC';
const GIPHY_LIMIT = 50;
const CACHE_TTL_MS = 30 * 60 * 1000;

const CATEGORIES = {
  kill: 'anime kill',
  hug: 'anime hug',
  slap: 'anime slap',
  kiss: 'anime kiss',
  marry: 'anime marry propose',
  dance: 'anime dance',
  cry: 'anime crying',
};

const cache = {};
for (const key of Object.keys(CATEGORIES)) {
 cache[key] = { urls: [], fetchedAt: 0 };
}

async function refreshCategory(category) {
 const query = CATEGORIES[category];
 if (!query) return false;
 try {
 const url = `https://api.giphy.com/v1/gifs/search?q=${encodeURIComponent(query)}&api_key=${GIPHY_KEY}&limit=${GIPHY_LIMIT}&rating=pg-13&lang=en`;
 const res = await fetch(url, { headers: { 'User-Agent': 'herox-helper/1.2' } });
 if (!res.ok) {
 console.error(`[giphy:${category}] HTTP ${res.status}`);
 return false;
 }
 const json = await res.json();
 const urls = [];
 for (const r of (json.data || [])) {
 const images = r.images || {};
 const gif =
 (images.downsized_large && images.downsized_large.url) ||
 (images.original && images.original.url) ||
 (images.downsized && images.downsized.url) ||
 (images.fixed_height && images.fixed_height.url);
 if (gif) urls.push(gif);
 }
 if (urls.length) {
 cache[category] = { urls, fetchedAt: Date.now() };
 console.log(`[giphy] cached ${urls.length} gifs for "${query}"`);
 return true;
 }
 } catch (e) {
 console.error(`[giphy:${category}] error:`, e.message);
 }
 return false;
}

async function getRandom(category = 'kill') {
 if (!cache[category]) return null;
 const stale = Date.now() - cache[category].fetchedAt > CACHE_TTL_MS;
 if (!cache[category].urls.length || stale) await refreshCategory(category);
 const urls = cache[category].urls;
 if (!urls.length) return null;
 return urls[Math.floor(Math.random() * urls.length)];
}

async function refreshAll() {
 await Promise.all(Object.keys(CATEGORIES).map(refreshCategory));
}

module.exports = {
 getRandom,
 refresh: refreshAll,
 refreshCategory,
 CATEGORIES,
};
