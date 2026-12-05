'use strict';

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data.json');
const BACKUP_FILE = path.join(__dirname, '..', 'data.json.bak');
const TMP_FILE = path.join(__dirname, '..', 'data.json.tmp');

function readJSON(file) {
  const raw = fs.readFileSync(file, 'utf8');
  if (!raw || !raw.trim()) throw new Error('empty file');
  return JSON.parse(raw);
}

function loadInitial() {

  try {
    return readJSON(DATA_FILE);
  } catch (e) {
    if (e.code !== 'ENOENT') {
      console.error('[db] data.json unreadable:', e.message);
    }

    try {
      if (fs.existsSync(BACKUP_FILE)) {
        const data = readJSON(BACKUP_FILE);
        console.warn('[db] recovered data from data.json.bak');

        try { fs.copyFileSync(BACKUP_FILE, DATA_FILE); } catch {  }
        return data;
      }
    } catch (e2) {
      console.error('[db] backup unreadable:', e2.message);
    }
    return {};
  }
}

let _data = loadInitial();

let _saveTimer = null;

function writeNow() {
  let json;
  try {
    json = JSON.stringify(_data, null, 2);
  } catch (e) {
    console.error('[db] JSON.stringify failed:', e.message);
    return;
  }
  try {

    const fd = fs.openSync(TMP_FILE, 'w');
    try {
      fs.writeSync(fd, json);

      try { fs.fsyncSync(fd); } catch {  }
    } finally {
      fs.closeSync(fd);
    }

    if (fs.existsSync(DATA_FILE)) {
      try { fs.copyFileSync(DATA_FILE, BACKUP_FILE); } catch {  }
    }

    fs.renameSync(TMP_FILE, DATA_FILE);
  } catch (e) {
    console.error('[db] save failed:', e.message);

    try { if (fs.existsSync(TMP_FILE)) fs.unlinkSync(TMP_FILE); } catch {  }
  }
}

function save() {

  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    _saveTimer = null;
    writeNow();
  }, 50);
}

function saveSync() {
  if (_saveTimer) {
    clearTimeout(_saveTimer);
    _saveTimer = null;
  }
  writeNow();
}

function getData() { return _data; }

function reload() {
  _data = loadInitial();
  return _data;
}

let _exitHooked = false;
function hookExit() {
  if (_exitHooked) return;
  _exitHooked = true;
  process.on('exit', () => { if (_saveTimer) saveSync(); });
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGUSR2']) {
    process.on(sig, () => {
      try { saveSync(); } catch {  }
      process.exit(0);
    });
  }
  process.on('uncaughtException', (e) => {
    console.error('[db] uncaughtException, flushing data:', e);
    try { saveSync(); } catch {  }

    setTimeout(() => process.exit(1), 100);
  });
}
hookExit();

module.exports = { getData, save, saveSync, reload, DATA_FILE };
