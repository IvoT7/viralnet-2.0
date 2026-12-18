import { describeUserStore } from '../../test/user-store.contract.js';
import { InMemoryUserStore, toPublicUser } from './user.store.js';

describeUserStore('In-memory', () => new InMemoryUserStore());

describe('toPublicUser', () => {
  it('never includes the password hash', () => {
    const user = toPublicUser({
      id: '1',
      email: 'a@b.mk',
      displayName: 'A',
      passwordHash: 'secret',
      role: 'user',
      createdAt: 'now',
    });
    expect(user).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(user)).not.toContain('secret');
  });
});
