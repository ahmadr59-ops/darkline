import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');

function runGit(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
}

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error('dist/index.html not found. Run npm.cmd run build first.');
}

const originUrl = runGit(rootDir, ['remote', 'get-url', 'origin']);
const tempDir = fs.mkdtempSync(path.join(tmpdir(), 'darkline-gh-pages-'));

try {
  fs.cpSync(distDir, tempDir, { recursive: true });
  fs.writeFileSync(path.join(tempDir, '.nojekyll'), '');

  runGit(tempDir, ['init', '-b', 'gh-pages']);
  runGit(tempDir, ['config', 'user.name', 'ahmadr59-ops']);
  runGit(tempDir, ['config', 'user.email', 'ahmadr59-ops@users.noreply.github.com']);
  runGit(tempDir, ['add', '-A']);
  runGit(tempDir, ['commit', '-m', 'Deploy DARKLINE production build to gh-pages']);
  runGit(tempDir, ['remote', 'add', 'origin', originUrl]);
  runGit(tempDir, ['push', '-f', 'origin', 'gh-pages']);
  console.log('Successfully pushed dist/ to gh-pages.');
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
