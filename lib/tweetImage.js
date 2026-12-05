'use strict';

const path = require('path');
const fs = require('fs');

let canvasLib = null;
try {
  canvasLib = require('@napi-rs/canvas');
} catch {
  try {
    canvasLib = require('canvas');
  } catch {
    canvasLib = null;
  }
}

const PINTEREST_BG_URL = 'https://i.pinimg.com/originals/86/d4/c2/86d4c2cdf22e30b8ae35bb6ee94d0475.jpg';
const BG_CACHE_PATH = path.join(__dirname, '..', 'assets', 'xtwi_bg.jpg');

function formatNumber(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

function formatTweetDate(d = new Date()) {
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12; if (h === 0) h = 12;
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${h}:${m} ${ampm} · ${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function wrapText(ctx, text, maxWidth) {
  const paragraphs = String(text).split('\n');
  const lines = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    if (!para) lines.push('');
  }
  return lines;
}

async function fetchBg(loadImage) {
  if (fs.existsSync(BG_CACHE_PATH)) {
    try { return await loadImage(BG_CACHE_PATH); } catch {}
  }
  try {
    const fetch = (() => { try { return require('node-fetch'); } catch { return global.fetch; } })();
    if (!fetch) return null;
    const res = await fetch(PINTEREST_BG_URL);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(path.dirname(BG_CACHE_PATH), { recursive: true });
    fs.writeFileSync(BG_CACHE_PATH, buf);
    return await loadImage(buf);
  } catch { return null; }
}

async function renderTweetImage(opts) {
  if (!canvasLib) return null;
  const { createCanvas, loadImage } = canvasLib;

  const displayName = (opts.displayName || 'user').slice(0, 32);
  const username = (opts.username || 'user').replace(/^@+/, '').slice(0, 32);
  const avatarUrl = opts.avatarUrl;
  const content = opts.content || '';
  const stats = Object.assign({ replies: 240, retweets: 768, likes: 3300, bookmarks: 215, views: 239800 }, opts.stats || {});

  const W = 1080;
  const PADDING_X = 60;
  const TEXT_MAX_WIDTH = W - PADDING_X * 2;
  const LINE_HEIGHT = 72;
  const FONT_TWEET = '56px sans-serif';

  const measureCanvas = createCanvas(10, 10);
  const mctx = measureCanvas.getContext('2d');
  mctx.font = FONT_TWEET;
  const lines = wrapText(mctx, content, TEXT_MAX_WIDTH);

  const TEXT_TOP = 340;
  const textBlockH = lines.length * LINE_HEIGHT;
  const DATE_Y = TEXT_TOP + textBlockH + 60;
  const STAT_Y = DATE_Y + 100;
  const H = STAT_Y + 120;

  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  const bg = await fetchBg(loadImage);
  if (bg) {
    ctx.save();
    const scaleX = W / bg.width;
    const scaleY = H / bg.height;
    const scale = Math.max(scaleX, scaleY);
    const drawW = bg.width * scale;
    const drawH = bg.height * scale;
    const offsetX = (W - drawW) / 2;
    const offsetY = (H - drawH) / 2;
    ctx.drawImage(bg, offsetX, offsetY, drawW, drawH);
    ctx.restore();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
  }

  const AV_SIZE = 96;
  const AV_X = PADDING_X;
  const AV_Y = 60;

  if (avatarUrl) {
    try {
      const fetch = (() => { try { return require('node-fetch'); } catch { return global.fetch; } })();
      let avatarImg = null;
      if (fetch) {
        const res = await fetch(avatarUrl);
        const buf = Buffer.from(await res.arrayBuffer());
        avatarImg = await loadImage(buf);
      }
      if (avatarImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(AV_X + AV_SIZE / 2, AV_Y + AV_SIZE / 2, AV_SIZE / 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatarImg, AV_X, AV_Y, AV_SIZE, AV_SIZE);
        ctx.restore();
      }
    } catch {}
  }

  const NAME_X = AV_X + AV_SIZE + 24;
  const NAME_Y = AV_Y + 12;

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(displayName, NAME_X, NAME_Y + 36);

  const BADGE_X = NAME_X + ctx.measureText(displayName).width + 14;
  const BADGE_Y = NAME_Y + 14;
  const BADGE_R = 20;
  ctx.save();
  ctx.translate(BADGE_X + BADGE_R, BADGE_Y + BADGE_R);
  ctx.fillStyle = '#1d9bf0';
  ctx.beginPath();
  ctx.arc(0, 0, BADGE_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(-2, 7);
  ctx.lineTo(10, -7);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#8b8b8b';
  ctx.font = '34px sans-serif';
  ctx.fillText(`@${username}`, NAME_X, NAME_Y + 82);

  const followText = 'Follow';
  ctx.font = 'bold 32px sans-serif';
  const followW = ctx.measureText(followText).width + 50;
  const followH = 60;
  const followX = W - PADDING_X - followW;
  const followY = AV_Y + 18;
  const r = followH / 2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(followX + r, followY);
  ctx.arcTo(followX + followW, followY, followX + followW, followY + followH, r);
  ctx.arcTo(followX + followW, followY + followH, followX, followY + followH, r);
  ctx.arcTo(followX, followY + followH, followX, followY, r);
  ctx.arcTo(followX, followY, followX + followW, followY, r);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(followText, followX + followW / 2, followY + followH / 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#ffffff';
  ctx.font = FONT_TWEET;
  let y = TEXT_TOP;
  for (const line of lines) {
    ctx.fillText(line, PADDING_X, y);
    y += LINE_HEIGHT;
  }

  ctx.fillStyle = '#8b8b8b';
  ctx.font = '32px sans-serif';
  const dateStr = formatTweetDate();
  ctx.fillText(dateStr, PADDING_X, DATE_Y);
  const dateW = ctx.measureText(dateStr).width;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px sans-serif';
  const viewsLabel = `  ·  ${formatNumber(stats.views)}`;
  ctx.fillText(viewsLabel, PADDING_X + dateW, DATE_Y);
  const viewsW = ctx.measureText(viewsLabel).width;
  ctx.fillStyle = '#8b8b8b';
  ctx.font = '32px sans-serif';
  ctx.fillText(' Views', PADDING_X + dateW + viewsW, DATE_Y);

  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PADDING_X, DATE_Y + 36);
  ctx.lineTo(W - PADDING_X, DATE_Y + 36);
  ctx.stroke();

  const iconSize = 32;
  const items = [
    { icon: 'reply', value: formatNumber(stats.replies) },
    { icon: 'rt', value: formatNumber(stats.retweets) },
    { icon: 'heart', value: formatNumber(stats.likes) },
    { icon: 'book', value: formatNumber(stats.bookmarks) },
    { icon: 'share', value: '' },
  ];
  const slotW = (W - PADDING_X * 2) / items.length;
  ctx.fillStyle = '#8b8b8b';
  ctx.strokeStyle = '#8b8b8b';
  ctx.lineWidth = 3;
  ctx.font = '28px sans-serif';
  for (let i = 0; i < items.length; i++) {
    const cx = PADDING_X + slotW * i + 10;
    drawTweetIcon(ctx, items[i].icon, cx, STAT_Y, iconSize);
    if (items[i].value) {
      ctx.fillStyle = '#8b8b8b';
      ctx.fillText(items[i].value, cx + iconSize + 16, STAT_Y + iconSize / 2 + 8);
    }
  }

  return canvas.toBuffer('image/png');
}

function drawTweetIcon(ctx, kind, x, y, size) {
  ctx.save();
  ctx.strokeStyle = '#8b8b8b';
  ctx.fillStyle = '#8b8b8b';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (kind) {
    case 'reply': {
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2 - 2, size / 2 - 2, Math.PI * 0.1, Math.PI * 0.9, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + size / 2 - 7, y + size - 4);
      ctx.lineTo(x + size / 2 + 2, y + size - 10);
      ctx.lineTo(x + size / 2 + 2, y + size - 2);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'rt': {
      ctx.beginPath();
      ctx.moveTo(x + 4, y + size - 6);
      ctx.lineTo(x + size - 4, y + size - 6);
      ctx.lineTo(x + size - 4, y + 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + size - 11, y + 4);
      ctx.lineTo(x + size - 4, y + 11);
      ctx.lineTo(x + size + 3, y + 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + size - 4, y + 6);
      ctx.lineTo(x + 4, y + 6);
      ctx.lineTo(x + 4, y + size - 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 3, y + size - 16);
      ctx.lineTo(x + 4, y + size - 10);
      ctx.lineTo(x + 11, y + size - 16);
      ctx.stroke();
      break;
    }
    case 'heart': {
      ctx.beginPath();
      const hx = x + size / 2;
      const hy = y + size / 2;
      ctx.moveTo(hx, hy + size / 3);
      ctx.bezierCurveTo(hx - size, hy - size / 3, hx - size / 3, hy - size, hx, hy - size / 6);
      ctx.bezierCurveTo(hx + size / 3, hy - size, hx + size, hy - size / 3, hx, hy + size / 3);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'book': {
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 2);
      ctx.lineTo(x + size - 5, y + 2);
      ctx.lineTo(x + size - 5, y + size);
      ctx.lineTo(x + size / 2, y + size - 9);
      ctx.lineTo(x + 5, y + size);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'share': {
      ctx.beginPath();
      ctx.moveTo(x + size / 2, y + 4);
      ctx.lineTo(x + size / 2, y + size - 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + size / 2 - 9, y + 13);
      ctx.lineTo(x + size / 2, y + 4);
      ctx.lineTo(x + size / 2 + 9, y + 13);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 4, y + size / 2);
      ctx.lineTo(x + 4, y + size);
      ctx.lineTo(x + size - 4, y + size);
      ctx.lineTo(x + size - 4, y + size / 2);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function isAvailable() { return !!canvasLib; }

module.exports = { renderTweetImage, isAvailable };
