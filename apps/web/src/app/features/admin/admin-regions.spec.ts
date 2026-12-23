import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../core/api/api-url';
import { I18n } from '../../core/i18n/i18n';
import { AdminRegions, type RegionRow } from './admin-regions';

const API = 'http://api.test/api';
const skopje: RegionRow = { id: 1, slug: 'skopje', name: 'Skopje', population: 526502, hospitalBeds: 632 };
const krushevo: RegionRow = { id: 21, slug: null, name: 'Krushevo', population: 5300, hospitalBeds: 6 };

function setup() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: API }],
  });
  TestBed.inject(I18n).set('en');
  const fixture = TestBed.createComponent(AdminRegions);
  return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
}

async function settle(fixture: ReturnType<typeof setup>['fixture']) {
  for (let i = 0; i < 3; i++) {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  }
  fixture.detectChanges();
}

function type(el: HTMLElement, name: string, value: string) {
  const input = el.querySelector<HTMLInputElement>(`[formcontrolname="${name}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('Admin: regions (FR-16)', () => {
  it('locks the engine cities and adds a region of your own', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne(`${API}/admin/regions`).flush([skopje]);
    await settle(fixture);
    expect(el.querySelector('tbody tr')!.textContent).toContain('from the model');
    expect(el.querySelectorAll('tbody button')).toHaveLength(0);

    type(el, 'name', 'Krushevo');
    type(el, 'population', '5300.5');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(el.textContent).toContain('A whole number from 100');
    http.expectNone(`${API}/admin/regions`);

    type(el, 'population', '5300');
    type(el, 'hospitalBeds', '6');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne({ method: 'POST', url: `${API}/admin/regions` });
    expect(req.request.body).toEqual({ name: 'Krushevo', population: 5300, hospitalBeds: 6 });
    req.flush(krushevo);
    await settle(fixture);
    http.expectOne(`${API}/admin/regions`).flush([skopje, krushevo]);
    await settle(fixture);
    expect(el.querySelectorAll('tbody tr')[1].querySelectorAll('button')).toHaveLength(2);
    http.verify();
  });
});
