import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

const app = createApp();

describe('Auth, Cookies & Rotating Refresh Tokens', () => {
  it('revokes every successor after concurrent refresh-token reuse', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({ name: 'Race User', email: 'race@example.com', password: 'Password123!' });
    const cookie = reg.headers['set-cookie'];
    const attempts = await Promise.all([request(app).post('/api/v1/auth/refresh').set('Cookie', cookie), request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)]);
    expect(attempts.some((attempt) => attempt.status === 401)).toBe(true);
    for (const attempt of attempts) {
      if (attempt.status === 200) {
        const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', attempt.headers['set-cookie']);
        expect(replay.status).toBe(401);
      } else expect(attempt.status).toBe(401);
    }
  });

  it('rejects untrusted auth origins and passwords exceeding bcrypt byte limit', async () => {
    expect((await request(app).post('/api/v1/auth/logout').set('Origin', 'https://evil.example')).status).toBe(403);
    expect((await request(app).post('/api/v1/auth/register').send({ name: 'Long Pass', email: 'long@example.com', password: 'A1!' + 'é'.repeat(40) })).status).toBe(400);
    expect((await request(app).post('/api/v1/auth/register').set('Content-Type', 'application/json').send('{')).status).toBe(400);
  });

  it('registers user, sets httpOnly refresh cookie, and fetches /me', async () => {
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Alex Rivera', email: 'alex@example.com', password: 'Password123!' });

    expect(regRes.status).toBe(201);
    expect(regRes.body.accessToken).toBeTruthy();
    expect(regRes.body.user.email).toBe('alex@example.com');

    const rawCookies = regRes.headers['set-cookie'] as unknown as string[];
    expect(rawCookies).toBeDefined();
    expect(rawCookies[0]).toContain('tandem_refresh_token=');
    expect(rawCookies[0]).toContain('HttpOnly');
    expect(rawCookies[0]).toContain('Path=/api/v1/auth');

    const meRes = await request(app)
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${regRes.body.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.name).toBe('Alex Rivera');
  });

  it('rejects duplicate registration and wrong login password', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Alex', email: 'dup@example.com', password: 'Password123!' });

    const dupRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Alex 2', email: 'dup@example.com', password: 'Password123!' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_EXISTS');

    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'dup@example.com', password: 'WrongPassword!' });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rotates refresh token on every use and revokes entire family on reuse detection', async () => {
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Alex', email: 'reuse@example.com', password: 'Password123!' });
    const cookie1 = regRes.headers['set-cookie'];

    const refresh1 = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1);
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.accessToken).toBeTruthy();
    const cookie2 = refresh1.headers['set-cookie'];
    expect(cookie2).toBeDefined();

    // Reuse old cookie1 -> triggers TOKEN_REUSE_DETECTED and revokes family
    const reuseRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie1);
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // Subsequent refresh with cookie2 MUST ALSO fail because the entire family was revoked
    const revokedFamilyRes = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie2);
    expect(revokedFamilyRes.status).toBe(401);
  });

  it('revokes session family on logout and rejects missing refresh cookies', async () => {
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Logout User', email: 'logout@example.com', password: 'Password123!' });
    const cookie = regRes.headers['set-cookie'];

    const logoutRes = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(afterLogout.status).toBe(401);

    const noCookie = await request(app).post('/api/v1/auth/refresh');
    expect(noCookie.status).toBe(401);
  });

  it('rejects NoSQL operator injection in login and register bodies via Zod', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: { $gt: '' }, password: 'Password123!' });
    expect(loginRes.status).toBe(400);
    expect(loginRes.body.error.code).toBe('VALIDATION_ERROR');

    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: { $ne: '' }, email: 'ok@example.com', password: 'Password123!' });
    expect(regRes.status).toBe(400);
  });
});
