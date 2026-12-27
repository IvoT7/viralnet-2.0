import type { UserStore } from '../src/users/user.store.js';

/** Same tests for the PostgreSQL and the in-memory user store. */
export function describeUserStore(name: string, makeStore: () => UserStore, cleanup?: (emails: string[]) => Promise<void>) {
  describe(`${name} user store`, () => {
    let store: UserStore;
    const emails: string[] = [];
    const email = () => {
      const e = `user-${Math.random().toString(16).slice(2, 10)}@viralnet.test`;
      emails.push(e);
      return e;
    };

    beforeEach(() => {
      store = makeStore();
    });

    afterAll(async () => {
      await cleanup?.(emails);
    });

    it('inserts and finds users by email and id', async () => {
      const e = email();
      const user = await store.insert({ email: e, displayName: 'Ana', passwordHash: 'hash', role: 'user' });
      expect(user.id).toMatch(/^[0-9a-f-]{36}$/);
      expect((await store.findByEmail(e))?.id).toBe(user.id);
      expect((await store.findById(user.id))?.displayName).toBe('Ana');
      expect(await store.findByEmail('nobody@viralnet.test')).toBeNull();
      expect(await store.findById('not-an-id')).toBeNull();
    });

    it('refuses a second account with the same email', async () => {
      const e = email();
      await store.insert({ email: e, displayName: 'One', passwordHash: 'h', role: 'user' });
      await expect(store.insert({ email: e, displayName: 'Two', passwordHash: 'h', role: 'admin' })).rejects.toThrow();
    });

    it('changes the role', async () => {
      const user = await store.insert({ email: email(), displayName: 'Vesna', passwordHash: 'h', role: 'user' });
      expect((await store.setRole(user.id, 'admin'))?.role).toBe('admin');
      expect((await store.findById(user.id))?.role).toBe('admin');
      expect(await store.setRole('00000000-0000-0000-0000-000000000000', 'admin')).toBeNull();
      expect(await store.setRole('not-an-id', 'admin')).toBeNull();
    });

    it('changes the name and the password, and a new password raises the token version', async () => {
      const user = await store.insert({ email: email(), displayName: 'Ana', passwordHash: 'old', role: 'user' });
      expect(user.tokenVersion).toBe(0);
      expect(await store.rename(user.id, 'Ана')).toMatchObject({ displayName: 'Ана', tokenVersion: 0 });
      expect(await store.setPassword(user.id, 'new')).toMatchObject({ passwordHash: 'new', tokenVersion: 1 });
      expect(await store.findById(user.id)).toMatchObject({ displayName: 'Ана', passwordHash: 'new', tokenVersion: 1 });
      expect(await store.rename('not-an-id', 'X')).toBeNull();
      expect(await store.setPassword('00000000-0000-0000-0000-000000000000', 'x')).toBeNull();
    });

    it('deletes a user', async () => {
      const e = email();
      const user = await store.insert({ email: e, displayName: 'Ana', passwordHash: 'h', role: 'user' });
      await store.delete(user.id);
      expect(await store.findByEmail(e)).toBeNull();
      await store.delete(user.id);
      await store.delete('not-an-id');
    });

    it('keeps the role', async () => {
      const admin = await store.insert({ email: email(), displayName: 'Admin', passwordHash: 'h', role: 'admin' });
      expect((await store.findById(admin.id))?.role).toBe('admin');
      expect((await store.list()).some((u) => u.id === admin.id)).toBe(true);
    });
  });
}
