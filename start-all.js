/**
 * Unified Startup Script - Starts all three applications in parallel
 * 
 * - DataVault  : Port 3000 (http://localhost:3000)
 * - ShopKart   : Port 3001 (http://localhost:3001)
 * - MediCare   : Port 3002 (http://localhost:3002)
 */
const { spawn } = require('child_process');
const path = require('path');

const apps = [
  { name: 'DataVault', dir: '.', script: 'server.js', color: '\x1b[36m' }, // Cyan
  { name: 'ShopKart', dir: 'demo-shopkart', script: 'server.js', color: '\x1b[32m' }, // Green
  { name: 'MediCare', dir: 'demo-healthcare', script: 'server.js', color: '\x1b[35m' }  // Magenta
];

console.log('\x1b[1m\x1b[33m%s\x1b[0m', '==================================================');
console.log('\x1b[1m\x1b[33m%s\x1b[0m', '      Starting Personal Data Ownership Platform   ');
console.log('\x1b[1m\x1b[33m%s\x1b[0m', '==================================================');

const processes = [];

apps.forEach(app => {
  const proc = spawn('node', [app.script], {
    cwd: path.resolve(__dirname, app.dir),
    shell: true
  });

  proc.stdout.on('data', data => {
    const lines = data.toString().trim().split('\n');
    lines.forEach(line => {
      if (line.trim()) {
        console.log(`${app.color}[${app.name}]\x1b[0m ${line}`);
      }
    });
  });

  proc.stderr.on('data', data => {
    const lines = data.toString().trim().split('\n');
    lines.forEach(line => {
      if (line.trim()) {
        console.error(`${app.color}[${app.name} ERROR]\x1b[31m ${line}\x1b[0m`);
      }
    });
  });

  proc.on('close', code => {
    console.log(`[${app.name}] process exited with code ${code}`);
  });

  processes.push(proc);
});

// Handle graceful exit
process.on('SIGINT', () => {
  console.log('\n\x1b[1m\x1b[31mShutting down all applications...\x1b[0m');
  processes.forEach(proc => {
    proc.kill();
  });
  setTimeout(() => process.exit(0), 500);
});
