// Export everyone who has signed in to any of your Firebase projects, for the admin "Emails" page.
//
//   node scripts/export-firebase-users.mjs
//
// Uses the Firebase CLI you are already logged in to (`firebase login`). For every project it runs
// `firebase auth:export`, keeps ONLY email, name, photo, provider, sign-up and last sign-in time
// (password hashes and everything else are dropped), and writes one file to your Downloads folder:
//   Downloads/codelove-firebase-users.json
// Then open admin.codelove.in → Users → Emails → "Import users file" and pick it.
// The file never goes into this (public) repo; the dashboard stores it in Firestore, readable by the owner only.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const fb = process.platform === 'win32' ? 'firebase.cmd' : 'firebase';
const run = (args) => execFileSync(fb, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });

// Only the projects listed in site/config.js → authProjects (the ones shown on the Emails page).
const cfg = readFileSync(new URL('../site/config.js', import.meta.url), 'utf8');
const block = (cfg.match(/authProjects:\s*\{([\s\S]*?)\}/) || [])[1] || '';
const wanted = new Set([...block.matchAll(/'([a-z0-9-]{3,40})'\s*:/g)].map((m) => m[1]));
const list = (JSON.parse(run(['projects:list', '--json'])).result || []).filter((p) => wanted.has(p.projectId));
const tmp = mkdtempSync(join(tmpdir(), 'fb-users-'));
const out = { exportedAt: Date.now(), projects: {} };
let total = 0;
try {
  for (const p of list) {
    const id = p.projectId, file = join(tmp, `${id}.json`);
    try {
      run(['auth:export', file, '--format=json', '--project', id]);
      const users = (JSON.parse(readFileSync(file, 'utf8')).users || []).map((u) => ({
        e: (u.email || '').toLowerCase(),
        n: u.displayName || '',
        ph: u.photoUrl || '',
        p: (u.providerUserInfo || []).map((x) => x.providerId).filter(Boolean).join(',') || (u.email ? 'password' : 'anonymous'),
        v: !!u.emailVerified,
        c: Number(u.createdAt) || 0,
        l: Number(u.lastSignedInAt) || 0,
        ...(u.disabled ? { d: true } : {}),
      }));
      out.projects[id] = { name: p.displayName || id, users };
      total += users.length;
      console.log(`${id.padEnd(26)} ${users.length} users`);
    } catch (e) {
      // A project without Firebase Authentication answers CONFIGURATION_NOT_FOUND: nothing to export there.
      const msg = `${e.stdout || ''}\n${e.stderr || ''}\n${e.message}`;
      console.log(`${id.padEnd(26)} skipped (${/CONFIGURATION_NOT_FOUND/.test(msg) ? 'no Authentication' : msg.split('\n').find((l) => /error/i.test(l)) || 'failed'})`);
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
const dl = existsSync(join(homedir(), 'Downloads')) ? join(homedir(), 'Downloads') : homedir();
const dest = join(dl, 'codelove-firebase-users.json');
writeFileSync(dest, JSON.stringify(out));
console.log(`\n${total} accounts from ${Object.keys(out.projects).length} projects → ${dest}`);
