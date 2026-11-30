'use strict';

const fs = require('node:fs');
const path = require('node:path');

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};
const TEXT_TYPES = /^(text\/|application\/json|image\/svg)/;

let cache;

function staticDir() {
  return process.env.STATIC_DIR || path.join(__dirname, '..', 'public');
}

// Only top-level regular files with a known extension can be served, so request
// paths are looked up by exact name and never resolved against the filesystem.
function loadFiles() {
  if (cache) return cache;
  cache = new Map();
  const dir = staticDir();
  if (!fs.existsSync(dir)) return cache;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const type = CONTENT_TYPES[path.extname(entry.name).toLowerCase()];
    if (entry.isFile() && type) {
      cache.set(entry.name, { type, data: fs.readFileSync(path.join(dir, entry.name)) });
    }
  }
  return cache;
}

function serveStatic(event) {
  const rawPath = (event && event.rawPath) || '/';
  const name = rawPath === '/' ? 'index.html' : rawPath.slice(1);
  const file = loadFiles().get(name);
  if (!file) {
    return {
      statusCode: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: 'Not found',
    };
  }
  const isText = TEXT_TYPES.test(file.type);
  return {
    statusCode: 200,
    headers: { 'Content-Type': file.type, 'Cache-Control': 'no-cache' },
    body: isText ? file.data.toString('utf8') : file.data.toString('base64'),
    isBase64Encoded: !isText,
  };
}

function resetCache() {
  cache = undefined;
}

module.exports = { serveStatic, resetCache };
