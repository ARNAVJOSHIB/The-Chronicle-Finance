/**
 * Chronicle Finance - Development Server Starter
 * 
 * This script starts the Next.js development server.
 * The frontend is a pure client-side TypeScript application.
 * Previous Python backend has been removed (July 2026 migration).
 */

const { spawn } = require('child_process');

const frontend = spawn('npx.cmd', ['next', 'dev'], {
  stdio: 'inherit',
  shell: true
});

frontend.on('error', (err) => {
  console.error('Failed to start Next.js dev server:', err);
  process.exit(1);
});

// Handle process termination
process.on('SIGINT', () => {
  frontend.kill();
  process.exit();
});

process.on('SIGTERM', () => {
  frontend.kill();
  process.exit();
});