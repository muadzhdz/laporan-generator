'use strict';

const path = require('path');
const { spawnSync } = require('child_process');

function exitWithProc(proc, label) {
  if (proc.error) {
    console.error(`${label} gagal dijalankan: ${proc.error.message}`);
    process.exit(1);
  }
  process.exit(Number.isInteger(proc.status) ? proc.status : 1);
}

function buildDockerArgs(cwd) {
  return [
    'run',
    '--rm',
    '-v',
    `${cwd}:/workspace`,
    'muadzhdz/laporan-generator',
    'sh',
    '-c',
    'typst --version && pandoc --version && python3 --version && node --version'
  ];
}

function run(argv = []) {
  const isWin = process.platform === 'win32';
  const packageRoot = path.join(__dirname, '..');

  if (argv.includes('--docker')) {
    console.log('Menjalankan verifikasi lingkungan Docker...');
    const proc = spawnSync('docker', buildDockerArgs(process.cwd()), { stdio: 'inherit' });
    exitWithProc(proc, 'Docker');
    return;
  }

  if (argv.includes('--nix')) {
    console.log('Menjalankan via Nix Flake...');
    const proc = spawnSync('nix', ['develop', '--command', './test.sh'], { stdio: 'inherit' });
    exitWithProc(proc, 'Nix');
    return;
  }

  if (isWin) {
    const psScript = path.join(packageRoot, 'scripts/setup-deps.ps1');
    const proc = spawnSync('powershell', ['-ExecutionPolicy', 'Bypass', '-File', psScript], { stdio: 'inherit' });
    exitWithProc(proc, 'Setup Windows');
  } else {
    const shScript = path.join(packageRoot, 'scripts/setup-deps.sh');
    const proc = spawnSync('bash', [shScript], { stdio: 'inherit' });
    exitWithProc(proc, 'Setup');
  }
}

module.exports = { run, buildDockerArgs };
