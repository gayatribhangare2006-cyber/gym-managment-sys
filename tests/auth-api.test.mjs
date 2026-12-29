import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
import esbuild from 'esbuild';

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const compiledRoot = await fs.mkdtemp(path.join(testDirectory, '.auth-api-'));
for (const sourcePath of [
  'app.ts', 'auth/token.ts', 'auth/types.ts', 'middleware/auth.ts', 'middleware/errors.ts',
  'models/Tenant.ts', 'models/User.ts', 'routes/auth.ts',
]) {
  const source = await fs.readFile(path.join(testDirectory, '..', 'server', sourcePath), 'utf8');
  const compiled = await esbuild.transform(source, { loader: 'ts', format: 'esm', target: 'es2022' });
  const outputPath = path.join(compiledRoot, 'server', sourcePath.replace(/\.ts$/, '.js'));
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, compiled.code);
}
const appModule = await import(pathToFileURL(path.join(compiledRoot, 'server', 'app.js')));
const tokenModule = await import(pathToFileURL(path.join(compiledRoot, 'server', 'auth', 'token.js')));
const { Tenant } = await import(pathToFileURL(path.join(compiledRoot, 'server', 'models', 'Tenant.js')));
const { User } = await import(pathToFileURL(path.join(compiledRoot, 'server', 'models', 'User.js')));
const { requireRoles } = await import(pathToFileURL(path.join(compiledRoot, 'server', 'middleware', 'auth.js')));

test('tenant and user schemas enforce tenant-scoped identity and hidden password hashes', () => {
  assert.equal(Tenant.schema.path('tenantId').options.unique, true);
  assert.equal(Tenant.schema.path('locationCode').options.unique, true);
  assert.equal(User.schema.path('passwordHash').options.select, false);
  assert.ok(User.schema.indexes().some(([keys, options]) => keys.tenantId === 1 && keys.email === 1 && options.unique === true));
});

test('role middleware denies roles outside an endpoint allowlist', () => {
  let deniedStatus = 0;
  let deniedBody;
  const deniedResponse = { status(code) { deniedStatus = code; return this; }, json(body) { deniedBody = body; return this; } };
  let continued = false;
  requireRoles('owner')({ auth: { role: 'coach' } }, deniedResponse, () => { continued = true; });
  assert.equal(deniedStatus, 403);
  assert.equal(deniedBody.error.code, 'FORBIDDEN');
  assert.equal(continued, false);

  requireRoles('owner')({ auth: { role: 'owner' } }, deniedResponse, () => { continued = true; });
  assert.equal(continued, true);
});

test('JWT access tokens preserve tenant identity and reject modified tokens', () => {
  const secret = 'test-secret-that-is-long-enough-for-auth-tests-2026';
  const claims = { sub: 'user-1', tenantId: 'tenant-a', tokenVersion: 0 };
  const token = tokenModule.signAccessToken(claims, secret);
  assert.deepEqual(tokenModule.verifyAccessToken(token, secret), claims);
  assert.equal(tokenModule.verifyAccessToken(`${token}x`, secret), null);
  assert.equal(tokenModule.verifyAccessToken(token, 'a-different-test-secret-that-is-long-enough-2026'), null);
});

test('auth routes reject missing sessions, validate login input, and clear the session cookie', async (t) => {
  process.env.JWT_ACCESS_SECRET = 'test-secret-that-is-long-enough-for-auth-tests-2026';
  process.env.MONGODB_URI = 'mongodb://unused.invalid/test';
  const server = appModule.createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const address = server.address();
  const base = `http://127.0.0.1:${address.port}`;

  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const unauthenticated = await fetch(`${base}/api/auth/me`);
  assert.equal(unauthenticated.status, 401);
  assert.equal((await unauthenticated.json()).error.code, 'UNAUTHENTICATED');

  const invalidLogin = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceCode: 'x', email: 'not-an-email', password: '' }),
  });
  assert.equal(invalidLogin.status, 400);
  assert.equal((await invalidLogin.json()).error.code, 'VALIDATION_ERROR');

  const malformedJson = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(malformedJson.status, 400);
  assert.equal((await malformedJson.json()).error.code, 'INVALID_JSON');

  const loggedOut = await fetch(`${base}/api/auth/logout`, { method: 'POST' });
  assert.equal(loggedOut.status, 204);
  assert.match(loggedOut.headers.get('set-cookie') ?? '', /gym_access=; Path=\/api; Expires=Thu, 01 Jan 1970/);
});

test.after(async () => fs.rm(compiledRoot, { recursive: true, force: true }));
