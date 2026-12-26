const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const apiDirectory = path.join(root, 'apps', 'api');
const webDirectory = path.join(root, 'apps', 'web');
const nextCli = require.resolve('next/dist/bin/next', { paths: [webDirectory] });
const services = [
  {
    name: 'API',
    command: process.execPath,
    args: [path.join(apiDirectory, 'dist', 'main.js')],
    cwd: apiDirectory,
    env: { ...process.env, API_PORT: process.env.API_PORT || '4000' },
  },
  {
    name: 'Web',
    command: process.execPath,
    args: [nextCli, 'start'],
    cwd: webDirectory,
    env: process.env,
  },
];

const children = [];
let stopping = false;

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  }
}

for (const service of services) {
  const child = spawn(service.command, service.args, {
    cwd: service.cwd,
    env: service.env,
    stdio: 'inherit',
  });
  children.push(child);
  child.on('error', (error) => {
    console.error(`${service.name} failed to start:`, error);
    stop(1);
  });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    console.error(`${service.name} exited unexpectedly (${signal || code})`);
    stop(1);
  });
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
