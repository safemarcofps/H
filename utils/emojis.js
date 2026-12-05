'use strict';
const EMOJI_CATALOG = require('../lib/emojis.json');
const customEmoji = (text) => {
  const match = /^<(a?):([^:]+):(\d+)>$/.exec(text);
  if (!match) throw new Error(`Invalid custom emoji in emoji catalog: ${text}`);
  return { name: match[2], id: match[3], animated: match[1] === 'a', text };
};

const EMOJI = {
  coin: EMOJI_CATALOG.custom_rvpcoins,
  gift: EMOJI_CATALOG.custom_gift,
  box: EMOJI_CATALOG.custom_box,
  cards: EMOJI_CATALOG.custom_cardvw,
  card: EMOJI_CATALOG.custom_card100,
  inventory: EMOJI_CATALOG.custom_ittoro,
  success: EMOJI_CATALOG.custom_toro_success,
  point: EMOJI_CATALOG.custom_point,
  left: EMOJI_CATALOG.custom_left,
  right: EMOJI_CATALOG.custom_right,
  premiumFree: EMOJI_CATALOG.custom_prmfree,
  premiumActive: EMOJI_CATALOG.custom_prmActivated,
  getPremium: EMOJI_CATALOG.custom_getpremium,
  clan: EMOJI_CATALOG.custom_clans,
};

const ROLES_LIST_EMOJI = {
  title: EMOJI_CATALOG.custom_roles,
};

const TICKET_EMOJI = {
  header: EMOJI_CATALOG.custom_ticket,
  pub: EMOJI_CATALOG.custom_allumi,
  bugs: EMOJI_CATALOG.custom_bughunter2,
  abuse: EMOJI_CATALOG.custom_discord_employee,
  server: EMOJI_CATALOG.custom_quarantined,
  staff: EMOJI_CATALOG.custom_bans,
  donate: EMOJI_CATALOG.custom_premiumbot,
  footer: EMOJI_CATALOG.custom_torocc,
};

const TICKET_LOG_EMOJI = {
  opened: EMOJI_CATALOG.custom_ticket_lock_open,
  closed: EMOJI_CATALOG.custom_ticket_lock_closed,
};

const SETUP_EMOJI = {
  param: EMOJI_CATALOG.custom_param,
  dropdown: EMOJI_CATALOG.custom_4151dropdownmenu,
};

const SERVER_EMOJI = {
  ownership: EMOJI_CATALOG.custom_ownership,
  members: EMOJI_CATALOG.custom_members,
  bot: EMOJI_CATALOG.custom_bot,
  text: EMOJI_CATALOG.custom_text,
  voice: EMOJI_CATALOG.custom_voicee,
  category: EMOJI_CATALOG.custom_categorys,
  thread: EMOJI_CATALOG.custom_thread,
  channels: EMOJI_CATALOG.custom_channels,
  region: EMOJI_CATALOG.custom_region,
  link: EMOJI_CATALOG.custom_link,
  emoji: EMOJI_CATALOG.custom_emoji,
  sticker: EMOJI_CATALOG.custom_sticker,
  boost: EMOJI_CATALOG.custom_boostmax,
  premiumActive: EMOJI_CATALOG.custom_prmActivated,
};

const FAIL = EMOJI_CATALOG.cross;

const BADGE_EMOJI = {
  hypesquadBravery: EMOJI_CATALOG.custom_house_bravery,
  rare: EMOJI_CATALOG.custom_rare_badge,
};

const APPLY_EMOJI = {
  staff: EMOJI_CATALOG.custom_emoji_1,
  designer: EMOJI_CATALOG.custom_designer,
  developer: EMOJI_CATALOG.custom_eardev,
  eventHoster: EMOJI_CATALOG.custom_eventHoster,
  partnership: EMOJI_CATALOG.custom_partner,
  review: EMOJI_CATALOG.custom_applyreview,
  accept: EMOJI_CATALOG.custom_toro_accepte,
  reject: EMOJI_CATALOG.custom_toro_reject,
};

const CLAIMROLES_EMOJI = {
  header: EMOJI_CATALOG.custom_link,
  add: customEmoji(EMOJI_CATALOG.custom_1484pluse),
  edit: customEmoji(EMOJI_CATALOG.custom_3639edit),
  remove: customEmoji(EMOJI_CATALOG.custom_1343logautomodminusd),
};

const ROLE_REQUEST_EMOJI = {
  header: APPLY_EMOJI.review,
  param: SETUP_EMOJI.param,
  dropdown: SETUP_EMOJI.dropdown,
  channel: EMOJI_CATALOG.custom_3639edit,
  add: EMOJI_CATALOG.custom_1484pluse,
  remove: EMOJI_CATALOG.custom_1343logautomodminusd,
  send: EMOJI.right,
  back: EMOJI.left,
  settings: SETUP_EMOJI.param,
  categories: EMOJI_CATALOG.custom_rr_categories,
  request: EMOJI_CATALOG.custom_link,
  member: SERVER_EMOJI.members,
  role: EMOJI_CATALOG.custom_rr_roles,
  accept: APPLY_EMOJI.accept,
  dmAccepted: EMOJI_CATALOG.custom_rr_accepted,
  dmDenied: EMOJI_CATALOG.custom_rr_denied,
  reject: APPLY_EMOJI.reject,
  success: EMOJI.success,
  point: EMOJI.point,
};

const LEADERBOARD_EMOJI = {
  title: EMOJI_CATALOG.custom_clans,
  top: EMOJI_CATALOG.custom__top_,
  ranks: {
    1: EMOJI_CATALOG.custom_1_,
    2: EMOJI_CATALOG.custom_2_,
    3: EMOJI_CATALOG.custom_3_,
    4: EMOJI_CATALOG.custom_4_,
    5: EMOJI_CATALOG.custom_5_,
    6: EMOJI_CATALOG.custom_6_,
    7: EMOJI_CATALOG.custom_7_,
    8: EMOJI_CATALOG.custom_8_,
    9: EMOJI_CATALOG.custom_9_,
  },
  zero: EMOJI_CATALOG.custom_0_,
  messages: EMOJI_CATALOG.custom_messages,
  invites: EMOJI_CATALOG.custom_invites,
  fake: EMOJI_CATALOG.custom_fake,
  left: EMOJI_CATALOG.custom_leftt,
  invite: EMOJI_CATALOG.custom_9437invite,
};

const NAME_STYLE_EMOJI = {
  font: customEmoji(EMOJI_CATALOG.custom_ns_font),
  effects: customEmoji(EMOJI_CATALOG.custom_ns_effects),
  home: customEmoji(EMOJI_CATALOG.custom_ns_home),
  title: customEmoji(EMOJI_CATALOG.custom_ns_house),
};

const INVITES_EMOJI = EMOJI_CATALOG.custom_invites_icon;

const VOICE_EMOJI = {
  title: EMOJI_CATALOG.custom_ohhh,
  lock: EMOJI_CATALOG.custom_vclock,
  unlock: EMOJI_CATALOG.custom_vcunlock,
  ghost: EMOJI_CATALOG.custom_vcghost,
  reveal: EMOJI_CATALOG.custom_vcreveal,
  name: EMOJI_CATALOG.custom_vcname,
  limit: EMOJI_CATALOG.custom_vclimit,
  claim: EMOJI_CATALOG.custom_vcclaim,
  kick: EMOJI_CATALOG.custom_vcdisconnect,
  activity: EMOJI_CATALOG.custom_vcactivity,
  owner: EMOJI_CATALOG.custom_vcinfo,
  info: EMOJI_CATALOG.custom_vc_info_icon,
};

const VOICEMASTER_EMOJI = {
  lock: customEmoji(EMOJI_CATALOG.custom_vm_lock),
  unlock: customEmoji(EMOJI_CATALOG.custom_vm_unlock),
  hide: customEmoji(EMOJI_CATALOG.custom_vm_hide),
  reveal: customEmoji(EMOJI_CATALOG.custom_vm_reveal),
  rename: customEmoji(EMOJI_CATALOG.custom_vm_rename),
  claim: customEmoji(EMOJI_CATALOG.custom_vm_claim),
  increase: customEmoji(EMOJI_CATALOG.custom_vm_increase),
  decrease: customEmoji(EMOJI_CATALOG.custom_vm_decrease),
  delete: customEmoji(EMOJI_CATALOG.custom_vm_delete),
  info: customEmoji(EMOJI_CATALOG.custom_vm_info),
  title: customEmoji(EMOJI_CATALOG.custom_vm_title),
};

const OWNER_EMOJI = {
  servers: EMOJI_CATALOG.custom_owner_servers,
  leave: EMOJI_CATALOG.custom_owner_leave,
  reload: EMOJI_CATALOG.custom_owner_reload,
  restart: EMOJI_CATALOG.custom_owner_restart,
};

const IQ_EMOJI = {
  title: EMOJI_CATALOG.custom_iq_brain,
  user: EMOJI_CATALOG.custom_iq_user,
  score: EMOJI_CATALOG.custom_iq_gauge,
  verdict: EMOJI_CATALOG.custom_iq_award,
};

const STATS_EMOJI = { title: EMOJI_CATALOG.custom_stats_heart };

const PING_EMOJI = { title: EMOJI_CATALOG.custom_ping };

const ROLES_EMOJI = {
  jail: EMOJI_CATALOG.custom_jail,
  muted: EMOJI_CATALOG.custom_servermuted,
  boy: EMOJI_CATALOG.custom_male_,
  girl: EMOJI_CATALOG.custom_female_png,
  unverified: EMOJI_CATALOG.custom_5139help,
  leader: SERVER_EMOJI.ownership,
  coleader: SERVER_EMOJI.members,
};

const USER_BADGE_EMOJI = {
  staff: EMOJI_CATALOG.custom_b_staff,
  partner: EMOJI_CATALOG.custom_b_partner,
  certifiedModerator: EMOJI_CATALOG.custom_b_certified_moderator,
  hypesquad: EMOJI_CATALOG.custom_b_hypesquad,
  house1: EMOJI_CATALOG.custom_b_hypesquad_house_1,
  house2: EMOJI_CATALOG.custom_b_hypesquad_house_2,
  house3: EMOJI_CATALOG.custom_b_hypesquad_house_3,
  bugHunter1: EMOJI_CATALOG.custom_b_bug_hunter_level_1,
  bugHunter2: EMOJI_CATALOG.custom_b_bug_hunter_level_2,
  earlySupporter: EMOJI_CATALOG.custom_b_early_supporter,
  verifiedDeveloper: EMOJI_CATALOG.custom_b_verified_developer,
  activeDeveloper: EMOJI_CATALOG.custom_b_active_developer,
  verifiedBot: EMOJI_CATALOG.custom_b_verified_bot,
  nitro: EMOJI_CATALOG.custom_b_premium,
  badge5: EMOJI_CATALOG.custom_badge5,
  boost: [
    EMOJI_CATALOG.custom_b_guild_booster_lvl1,
    EMOJI_CATALOG.custom_b_guild_booster_lvl2,
    EMOJI_CATALOG.custom_b_guild_booster_lvl3,
    EMOJI_CATALOG.custom_b_guild_booster_lvl4,
    EMOJI_CATALOG.custom_b_guild_booster_lvl5,
    EMOJI_CATALOG.custom_b_guild_booster_lvl6,
    EMOJI_CATALOG.custom_b_guild_booster_lvl7,
    EMOJI_CATALOG.custom_b_guild_booster_lvl8,
    EMOJI_CATALOG.custom_b_guild_booster_lvl9,
  ],
};

const SUGGEST_EMOJI = {
  header: EMOJI_CATALOG.custom_early_supporter,
  accept: APPLY_EMOJI.accept,
  reject: APPLY_EMOJI.reject,
};

const HONEYPOT_EMOJI = {
  pot: EMOJI_CATALOG.custom_pot,
  brand: EMOJI_CATALOG.custom_vynelcc,
};

const BOOSTERS_EMOJI = {
  header: EMOJI_CATALOG.custom_boosterr,
};

let EXPORTS = { USER_BADGE_EMOJI, IQ_EMOJI, STATS_EMOJI, PING_EMOJI, ROLES_EMOJI, ROLES_LIST_EMOJI, EMOJI, VOICE_EMOJI, OWNER_EMOJI, VOICEMASTER_EMOJI, INVITES_EMOJI, NAME_STYLE_EMOJI, FAIL, LEADERBOARD_EMOJI, ROLE_REQUEST_EMOJI, TICKET_EMOJI, TICKET_LOG_EMOJI, SETUP_EMOJI, SERVER_EMOJI, BADGE_EMOJI, APPLY_EMOJI, CLAIMROLES_EMOJI, SUGGEST_EMOJI, HONEYPOT_EMOJI, BOOSTERS_EMOJI };

const mapFile = require('path').join(__dirname, '..', 'data', 'emoji-map.json');
if (require('fs').existsSync(mapFile)) {
  const map = JSON.parse(require('fs').readFileSync(mapFile, 'utf8'));
  const remap = (value) => {
    if (typeof value === 'string') {
      return value.replace(/<(a?):([^:>]+):(\d+)>/g, (full, anim, name, id) => {
        const entry = map[id];
        if (!entry) return full;
        const newId = typeof entry === 'string' ? entry : entry.id;
        const newAnim = typeof entry === 'string' ? anim : (entry.animated ? 'a' : '');
        return `<${newAnim}:${name}:${newId}>`;
      });
    }
    if (Array.isArray(value)) return value.map(remap);
    if (value && typeof value === 'object') {
      const out = {};
      for (const key of Object.keys(value)) {
        if (key === 'id' && map[value[key]]) {
          const entry = map[value[key]];
          out[key] = typeof entry === 'string' ? entry : entry.id;
        } else out[key] = remap(value[key]);
      }
      return out;
    }
    return value;
  };
  if (Object.keys(map).length) EXPORTS = remap(EXPORTS);
}

module.exports = EXPORTS;
