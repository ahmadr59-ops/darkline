import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:path';

const rootDir = process.cwd();
const distDir = pathJoin(rootDir, 'dist');

function pathJoin(...parts) {
  return parts.join('\\');
}

function runGit(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
}

if (!fs.existsSync(pathJoin(distDir, 'index.html'))) {
  throw new Error('dist/index.html not found. Run npm.cmd run build first.');
}

const originUrl = runGit(rootDir, ['remote', 'get-url', 'origin']);
const tempDir = fs.mkdtempSync(pathJoin(os.tmpdir(), 'darkline-gh-pages-'));

try {
  fs.cpSync(distDir, tempDir, { recursive: true });
  fs.writeFileSync(pathJoin(tempDir, '.nojekyll'), '');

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
