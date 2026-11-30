'use strict';

// Runs as the npm "prepack" hook, which `sam build` triggers, so the Lambda
// package always contains the current frontend under public/.
const fs = require('node:fs');
const path = require('node:path');

const src = path.join(__dirname, '..', '..', 'frontend');
const dest = path.join(__dirname, '..', 'public');

fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
console.log(`Copied ${src} -> ${dest}`);
