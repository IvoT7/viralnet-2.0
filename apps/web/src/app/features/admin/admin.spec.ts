import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../core/api/api-url';
import { Auth, type User } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { Admin, type Activity } from './admin';
import { AdminPathogens } from './admin-pathogens';
import { AdminRegions } from './admin-regions';

/** The sections with their own requests are tested in their own files. */
@Component({ selector: 'vn-admin-pathogens', template: '' })
class PathogensStub {}
@Component({ selector: 'vn-admin-regions', template: '' })
class RegionsStub {}

const API = 'http://api.test/api';
const user = (id: string, displayName: string, role: User['role']): User => ({
  id,
  email: `${id}@viralnet.test`,
  displayName,
  role,
  createdAt: '2026-12-20T10:00:00.000Z',
});

const activity: Activity = {
  users: { total: 12, lastWeek: 3, admins: 2 },
  scenarios: { total: 40, lastWeek: 5 },
  runs: { total: 1234, lastWeek: 50 },
  games: { total: 9, lastWeek: 9 },
  multiplayer: { total: 23, lastWeek: 6 },
  achievements: { total: 17 },
};

function setupAdmin() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: API_URL, useValue: API },
      { provide: Auth, useValue: { user: signal(user('me', 'Konstantin', 'admin')) } },
    ],
  });
  TestBed.overrideComponent(Admin, {
    remove: { imports: [AdminPathogens, AdminRegions] },
    add: { imports: [PathogensStub, RegionsStub] },
  });
  TestBed.inject(I18n).set('en');
  const fixture = TestBed.createComponent(Admin);
  return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
}

async function settle(fixture: ReturnType<typeof setupAdmin>['fixture']) {
  for (let i = 0; i < 3; i++) {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  }
  fixture.detectChanges();
}

describe('Admin page (/admin): users and roles (FR-17)', () => {
  it('changes another user’s role, but not your own', async () => {
    const { fixture, http, el } = setupAdmin();
    await settle(fixture);
    http.expectOne(`${API}/users`).flush([user('me', 'Konstantin', 'admin'), user('u2', 'Ana', 'user')]);
    http.expectOne(`${API}/admin/activity`).flush(activity);
    await settle(fixture);

    const selects = el.querySelectorAll<HTMLSelectElement>('select');
    expect(selects).toHaveLength(1);
    expect(el.querySelector(`label[for="role-u2"]`)?.textContent).toContain('Ana');

    selects[0].value = 'admin';
    selects[0].dispatchEvent(new Event('change'));
    const req = http.expectOne({ method: 'PATCH', url: `${API}/users/u2/role` });
    expect(req.request.body).toEqual({ role: 'admin' });
    req.flush(user('u2', 'Ana', 'admin'));
    await settle(fixture);
    http.expectOne(`${API}/users`).flush([user('me', 'Konstantin', 'admin'), user('u2', 'Ana', 'admin')]);
    http.expectOne(`${API}/admin/activity`).flush(activity);
    http.verify();
  });

  it('shows the activity overview (FR-18)', async () => {
    const { fixture, http, el } = setupAdmin();
    await settle(fixture);
    http.expectOne(`${API}/users`).flush([]);
    http.expectOne(`${API}/admin/activity`).flush(activity);
    await settle(fixture);
    const tiles = el.querySelectorAll('.kpi');
    expect(tiles).toHaveLength(6);
    expect(tiles[0].textContent).toContain('12');
    expect(tiles[0].textContent).toContain('+3 this week');
    expect(tiles[0].textContent).toContain('2 admins');
    expect(tiles[2].textContent).toContain('1,234');
    expect(tiles[4].textContent).toContain('23');
    expect(tiles[5].textContent).toContain('17');
    http.verify();
  });
});
