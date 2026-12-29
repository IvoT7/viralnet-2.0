import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../core/api/api-url';
import { I18n } from '../../core/i18n/i18n';
import { ToastService } from '../../shared/toast';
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

function button(el: HTMLElement, text: string) {
  return [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(text))!;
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

  it('changes a region of your own', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne(`${API}/admin/regions`).flush([krushevo]);
    await settle(fixture);
    button(el, 'Edit').click();
    await settle(fixture);
    type(el, 'hospitalBeds', '12');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne({ method: 'PATCH', url: `${API}/admin/regions/21` });
    expect(req.request.body).toEqual({ name: 'Krushevo', population: 5300, hospitalBeds: 12 });
  });

  describe('deleting and errors', () => {
    const toast = () => TestBed.inject(ToastService).toasts().at(-1);
    async function open() {
      const page = setup();
      await settle(page.fixture);
      page.http.expectOne(`${API}/admin/regions`).flush([skopje, krushevo]);
      await settle(page.fixture);
      return page;
    }
    afterEach(() => vi.restoreAllMocks());

    it('deletes only after a yes, and closes the form if it was open there', async () => {
      const { fixture, http, el } = await open();
      const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
      button(el, 'Delete').click();
      http.expectNone(`${API}/admin/regions/${krushevo.id}`);
      expect(ask.mock.calls[0][0]).toContain(krushevo.name);

      ask.mockReturnValue(true);
      button(el, 'Edit').click();
      await settle(fixture);
      expect(el.textContent).toContain(`Editing: ${krushevo.name}`);
      button(el, 'Delete').click();
      http.expectOne({ method: 'DELETE', url: `${API}/admin/regions/${krushevo.id}` }).flush(null);
      await settle(fixture);
      expect(toast()).toMatchObject({ tone: 'success', text: expect.stringContaining(krushevo.name) });
      expect(el.textContent).not.toContain('Editing:');
      http.expectOne(`${API}/admin/regions`).flush([skopje]);
      await settle(fixture);
      expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
      http.verify();
    });

    it('keeps the row when deleting did not work', async () => {
      const { fixture, http, el } = await open();
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      button(el, 'Delete').click();
      http.expectOne(`${API}/admin/regions/${krushevo.id}`).flush(null, { status: 500, statusText: 'x' });
      await settle(fixture);
      expect(toast()).toMatchObject({ tone: 'danger', text: 'That did not work. Try again.' });
      expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
      http.verify();
    });

    it.each([
      [409, 'That name already exists.'],
      [500, 'That did not work. Try again.'],
    ])('explains why it was not saved and keeps what was typed (%i)', async (status, text) => {
      const { fixture, http, el } = await open();
      type(el, 'name', 'Taken');
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      http.expectOne({ method: 'POST', url: `${API}/admin/regions` }).flush(null, { status, statusText: 'x' });
      await settle(fixture);
      expect(toast()).toMatchObject({ tone: 'danger', text });
      expect(el.querySelector<HTMLInputElement>('[formcontrolname="name"]')!.value).toBe('Taken');
      expect(button(el, 'Save').disabled).toBe(false);
    });

    it('does not take spaces as a name', async () => {
      const { fixture, http, el } = await open();
      type(el, 'name', '    ');
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle(fixture);
      expect(el.querySelectorAll('.field-error')).toHaveLength(1);
      http.verify();
    });

    it('cancel empties the form for a new one', async () => {
      const { fixture, el } = await open();
      button(el, 'Edit').click();
      await settle(fixture);
      button(el, 'Cancel').click();
      await settle(fixture);
      expect(el.querySelector<HTMLInputElement>('[formcontrolname="name"]')!.value).toBe('');
      expect(el.textContent).not.toContain('Editing:');
    });
  });
});
