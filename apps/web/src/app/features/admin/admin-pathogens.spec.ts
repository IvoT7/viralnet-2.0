import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../core/api/api-url';
import { I18n } from '../../core/i18n/i18n';
import { ToastService } from '../../shared/toast';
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

  describe('deleting and errors', () => {
    const toast = () => TestBed.inject(ToastService).toasts().at(-1);
    async function open() {
      const page = setup();
      await settle(page.fixture);
      page.http.expectOne(`${API}/admin/pathogens`).flush([covid, zombie]);
      await settle(page.fixture);
      return page;
    }
    afterEach(() => vi.restoreAllMocks());

    it('deletes only after a yes, and closes the form if it was open there', async () => {
      const { fixture, http, el } = await open();
      const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
      button(el, 'Delete').click();
      http.expectNone(`${API}/admin/pathogens/${zombie.id}`);
      expect(ask.mock.calls[0][0]).toContain(zombie.name);

      ask.mockReturnValue(true);
      button(el, 'Edit').click();
      await settle(fixture);
      expect(el.textContent).toContain(`Editing: ${zombie.name}`);
      button(el, 'Delete').click();
      http.expectOne({ method: 'DELETE', url: `${API}/admin/pathogens/${zombie.id}` }).flush(null);
      await settle(fixture);
      expect(toast()).toMatchObject({ tone: 'success', text: expect.stringContaining(zombie.name) });
      expect(el.textContent).not.toContain('Editing:');
      http.expectOne(`${API}/admin/pathogens`).flush([covid]);
      await settle(fixture);
      expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
      http.verify();
    });

    it('keeps the row when deleting did not work', async () => {
      const { fixture, http, el } = await open();
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      button(el, 'Delete').click();
      http.expectOne(`${API}/admin/pathogens/${zombie.id}`).flush(null, { status: 500, statusText: 'x' });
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
      http.expectOne({ method: 'POST', url: `${API}/admin/pathogens` }).flush(null, { status, statusText: 'x' });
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
