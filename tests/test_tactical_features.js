/**
 * Automated Verification for V3.0 Military Squadron Briefing & Tactical Features
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT_DIR = path.resolve(__dirname, '..');

// Minimal localStorage mock for Node test environment
const memStore = new Map();
global.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k)
};

console.log('=== VERIFYING V3.0 TACTICAL FEATURES & DATA FIXES ===');

// 1. Check new files exist
['manifest.json', 'sw.js', 'assets/js/audio.js', 'assets/js/tactical-modes.js'].forEach(f => {
  assert(fs.existsSync(path.join(ROOT_DIR, f)), `Missing required V3 file: ${f}`);
});
console.log('  ✓ PASS: PWA manifest, service worker, audio.js, and tactical-modes.js exist.');

// 2. Check BO-105 description fix & S-300C count
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'data/aircraft-index.json'), 'utf8'));
const bo105 = catalog.find(c => c.aircraft === 'BO-105');
assert(bo105 && bo105.description && bo105.description.trim().length > 10, 'BO-105 must have a non-empty description');
const s300 = catalog.find(c => c.aircraft === 'SIKORSKY S-300C');
assert.strictEqual(s300.totalQuestions, 21, 'SIKORSKY S-300C count must be 21');
console.log('  ✓ PASS: BO-105 description populated and S-300C question count synced.');

// 3. Test Storage V3: Profile, Settings, SRS, Readiness, Weak Spots & Backup
const Storage = require(path.join(ROOT_DIR, 'assets/js/storage.js'));

const prof = Storage.saveProfile({ name: 'Lettu Cpn Test', rankNrp: '112233', squadron: 'Skadron 11' });
assert.strictEqual(Storage.getProfile().name, 'Lettu Cpn Test');
assert.strictEqual(prof.squadron, 'Skadron 11');

const q1 = { id: 'TEST-Q1', aircraft: 'AH-64E', category: 'AIRSPEED' };
const q2 = { id: 'TEST-Q2', aircraft: 'AH-64E', category: 'ENGINE FIRE' };

Storage.recordSRS(q1, 2); // box 1
Storage.recordSRS(q1, 3); // box 3
Storage.recordSRS(q2, 0); // box 0, wrong: 1

const srs = Storage.getSRS();
assert.strictEqual(srs['TEST-Q1'].box, 3, 'SRS box should advance on good/easy ratings');
assert.strictEqual(srs['TEST-Q2'].box, 0, 'SRS box should reset to 0 on wrong rating');
assert.strictEqual(srs['TEST-Q2'].wrong, 1, 'SRS should track wrong count');

const weak = Storage.getWeakSpots('AH-64E');
assert.strictEqual(weak.length, 1);
assert.strictEqual(weak[0].id, 'TEST-Q2');

const readiness = Storage.getAircraftReadiness('AH-64E', 10);
assert(readiness > 0, 'Aircraft readiness should reflect SRS progress');

// Backup export / import validation
const backup = Storage.exportAllData();
assert.strictEqual(backup.schema, 'squadron-boldface-backup-v1');
const badRes = Storage.importAllData({ invalid: true });
assert.strictEqual(badRes.ok, false, 'Invalid backup schema must be rejected');

memStore.clear();
const okRes = Storage.importAllData(backup);
assert.strictEqual(okRes.ok, true, 'Valid backup must import cleanly');
assert.strictEqual(Storage.getProfile().name, 'Lettu Cpn Test', 'Profile restored after import');
console.log('  ✓ PASS: Profile, SRS mastery, weak spots, readiness, and backup export/import verified.');

// 4. Check HTML contains all new tactical views & modals
const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
['view-flashcard', 'view-drill', 'view-analytics', 'cmd-palette-modal', 'settings-modal', 'printable-certificate'].forEach(id => {
  assert(html.includes(`id="${id}"`), `index.html must include #${id}`);
});
console.log('  ✓ PASS: index.html includes Flashcard SRS, Speed Drill, Analytics, Command Palette, Settings & Certificate.');

console.log('=== ALL V3.0 TACTICAL FEATURE TESTS PASSED ===\n');
