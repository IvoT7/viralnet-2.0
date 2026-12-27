import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../core/api/api-url';
import { I18n } from '../../core/i18n/i18n';
import { AdminPathogens, type PathogenRow } from './admin-pathogens';

const API = 'http://api.test/api';
const covid: PathogenRow = { id: 1, slug: 'covid19', name: 'COVID-19', beta: 0.4, incubationDays: 5, infectiousDays: 7, mortalityRate: 0.006, preset: true };
const zombie: PathogenRow = { id: 7, slug: 'custom-ab12', name: 'Zombie flu', beta: 0.6, incubationDays: 3, infectiousDays: 5, mortalityRate: 0.05, preset: false };

function setup() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: API }],
  });
  TestBed.inject(I18n).set('en');
  const fixture = TestBed.createComponent(AdminPathogens);
  return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
}

async function settle(fixture: ReturnType<typeof setup>['fixture']) {
  for (let i = 0; i < 3; i++) {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  }
  fixture.detectChanges();
}

function button(el: HTMLElement, text: string) {
  return [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(text))!;
}

function type(el: HTMLElement, name: string, value: string) {
  const input = el.querySelector<HTMLInputElement>(`[formcontrolname="${name}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('Admin: diseases (FR-16)', () => {
  it('only lets you edit and delete your own diseases', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne(`${API}/admin/pathogens`).flush([covid, zombie]);
    await settle(fixture);
    const rows = el.querySelectorAll('tbody tr');
    expect(rows[0].textContent).toContain('preset');
    expect(rows[0].querySelectorAll('button')).toHaveLength(0);
    expect(rows[1].querySelectorAll('button')).toHaveLength(2);
    http.verify();
  });

  it('adds a disease with the fatality rate sent as a share', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne(`${API}/admin/pathogens`).flush([covid]);
    await settle(fixture);

    type(el, 'name', 'Zombie flu');
    type(el, 'beta', '0.6');
    type(el, 'incubationDays', '3');
    type(el, 'infectiousDays', '5');
    type(el, 'mortalityPercent', '5');
    await settle(fixture);
    expect(el.textContent).toContain('R₀ = β × infectious period = 3.0');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne({ method: 'POST', url: `${API}/admin/pathogens` });
    expect(req.request.body).toEqual({ name: 'Zombie flu', beta: 0.6, incubationDays: 3, infectiousDays: 5, mortalityRate: 0.05 });
    req.flush(zombie);
    await settle(fixture);
    http.expectOne(`${API}/admin/pathogens`).flush([covid, zombie]);
    http.verify();
  });

  it('does not send a form with a wrong number, and edits an existing disease', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne(`${API}/admin/pathogens`).flush([covid, zombie]);
    await settle(fixture);

    button(el, 'Edit').click();
    await settle(fixture);
    expect(el.textContent).toContain('Editing: Zombie flu');
    expect(el.querySelector<HTMLInputElement>('[formcontrolname="mortalityPercent"]')!.value).toBe('5');

    type(el, 'beta', '99');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(el.textContent).toContain('A number from 0.01 to 10');
    http.expectNone(`${API}/admin/pathogens/7`);

    type(el, 'beta', '0.9');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne({ method: 'PATCH', url: `${API}/admin/pathogens/7` });
    expect(req.request.body.beta).toBe(0.9);
    req.flush({ ...zombie, beta: 0.9 });
    await settle(fixture);
    http.expectOne(`${API}/admin/pathogens`).flush([covid, { ...zombie, beta: 0.9 }]);
    http.verify();
  });
});
