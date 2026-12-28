/**
 * Runs once, after Playwright has started the API and before any test. Makes the accounts the
 * accessibility tests log in with, and passes their tokens to every worker in environment variables.
 * Doing this once matters: register and login are rate limited (10 a minute per visitor), and each
 * worker making its own accounts went over that on computers with many cores.
 */
const API = 'http://localhost:3001/api';

async function account(email: string, displayName: string): Promise<string> {
  const data = { email, password: 'password123', displayName };
  const post = (path: string, body: object) =>
    fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let res = await post('/auth/register', data);
  // A reused API (npm run dev:server) may already have it: log in instead.
  if (res.status === 409) res = await post('/auth/login', { email, password: data.password });
  if (!res.ok) throw new Error(`Could not get a test account for ${email}: ${res.status}`);
  return ((await res.json()) as { token: string }).token;
}

/** Puts one finished game on the leaderboard, with masks on from the first day. */
async function playGame(token: string): Promise<void> {
  await fetch(`${API}/leaderboard`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ pathogenId: 'influenza', originCityId: 'skopje', difficulty: 'normal', seed: 7, moves: [{ day: 0, policyId: 'masks' }] }),
  });
}

export default async function globalSetup(): Promise<void> {
  const player = await account('a11y-player@viralnet.test', 'Axe');
  // One game on the leaderboard, so the leaderboard, profile and admin pages have something to show.
  await playGame(player);
  // ADMIN_EMAILS in playwright.config.ts makes this one an admin.
  const admin = await account('a11y-admin@viralnet.test', 'Admin');
  // Opens the audience mode rooms; its own account, because a host has one room at a time.
  const host = await account('a11y-host@viralnet.test', 'Host');
  // The game the replay tests watch. Not the player's: that one also plays today's challenge, which others can't watch.
  await playGame(host);
  process.env['E2E_HOST_TOKEN'] = host;
  process.env['E2E_PLAYER_TOKEN'] = player;
  process.env['E2E_ADMIN_TOKEN'] = admin;
}
