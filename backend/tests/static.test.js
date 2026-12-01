'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { handler } = require('../src/handlers/api');
const { resetCache } = require('../src/static');

let dir;

function get(rawPath, routeKey = 'GET /{proxy+}') {
  return handler({ routeKey, rawPath });
}

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'static-test-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Deployment Tracker</title>');
  fs.writeFileSync(path.join(dir, 'app.js'), 'console.log(1);');
  fs.writeFileSync(path.join(dir, 'style.css'), 'body{}');
  fs.writeFileSync(path.join(dir, 'icon.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  fs.writeFileSync(path.join(dir, 'notes.md'), 'not served');
  fs.mkdirSync(path.join(dir, 'sub'));
  fs.writeFileSync(path.join(dir, 'sub', 'nested.js'), 'nested');
  process.env.STATIC_DIR = dir;
  resetCache();
});

afterAll(() => {
  delete process.env.STATIC_DIR;
  resetCache();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('static frontend', () => {
  test('GET / serves index.html', async () => {
    const res = await get('/', 'GET /');

    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toBe('text/html; charset=utf-8');
    expect(res.body).toContain('<title>Deployment Tracker</title>');
    expect(res.isBase64Encoded).toBe(false);
  });

  test.each([
    ['/app.js', 'text/javascript; charset=utf-8'],
    ['/style.css', 'text/css; charset=utf-8'],
    ['/index.html', 'text/html; charset=utf-8'],
  ])('GET %s uses the right content type', async (p, type) => {
    const res = await get(p);

    expect(res.statusCode).toBe(200);
    expect(res.headers['Content-Type']).toBe(type);
  });

  test('binary files are base64 encoded', async () => {
    const res = await get('/icon.png');

    expect(res.statusCode).toBe(200);
    expect(res.isBase64Encoded).toBe(true);
    expect(Buffer.from(res.body, 'base64')).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  });

  test.each([
    '/missing.js',
    '/notes.md',
    '/sub/nested.js',
    '/../package.json',
    '/..%2Fpackage.json',
    '/%2e%2e/src/static.js',
    '/sub',
  ])('GET %s returns 404', async (p) => {
    const res = await get(p);

    expect(res.statusCode).toBe(404);
  });
});
