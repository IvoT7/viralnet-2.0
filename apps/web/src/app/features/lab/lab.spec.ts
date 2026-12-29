import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { runEnsemble } from '@viralnet/engine';
import { settle } from '../../../testing/settle';
import { button, ChartStub } from '../../../testing/stubs';
import { API_URL } from '../../core/api/api-url';
import { I18n } from '../../core/i18n/i18n';
import { Chart } from '../../shared/chart';
import { ToastService } from '../../shared/toast';
import { immuneCount, Lab } from './lab';
import { decodeShared, encodeShared, type SharedScenario } from './share-link';

vi.mock('jspdf', () => ({ jsPDF: vi.fn() }));

const small: SharedScenario = {
  p: 'influenza',
  r0: 1.6,
  inc: 2,
  inf: 5,
  ifr: 0.1,
  pop: 5000,
  i0: 10,
  im: 10,
  d: 60,
  n: 5,
  seed: 7,
  iv: [['masks', 5, 30]],
};
const API = 'http://api.test/api';

describe('Simulation Lab (FR-03–07)', () => {
  let fixture: ComponentFixture<Lab>;
  let page: HTMLElement;
  let http: HttpTestingController;
  const t = (key: string, params?: Record<string, string>) => TestBed.inject(I18n).t(key, params);
  const lab = () => fixture.componentInstance as any;
  const toast = () => TestBed.inject(ToastService).toasts().at(-1)?.text;

  /** Opens the page with a small scenario. Without a worker (jsdom) the simulation runs right here. */
  async function open(inputs: { s?: string; id?: string } = { s: encodeShared(small) }) {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: API }],
    });
    TestBed.overrideComponent(Lab, { remove: { imports: [Chart] }, add: { imports: [ChartStub] } });
    TestBed.inject(I18n).set('en');
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Lab);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    page = fixture.nativeElement;
    await settle();
  }
  const simulated = async () => {
    await vi.waitFor(() => expect(lab().sim.result() !== null && !lab().sim.running()).toBe(true), { timeout: 4000 });
    await settle();
  };
  const click = async (label: string) => {
    button(page, label).click();
    await settle();
  };

  beforeEach(() => {
    localStorage.clear();
    history.replaceState(null, '', '/lab');
  });
  afterEach(() => vi.restoreAllMocks());

  it('opens a shared link with exactly that scenario and simulates it', async () => {
    await open();
    expect(toast()).toBe(t('lab.loadedShared'));
    await simulated();
    expect(lab().form.getRawValue()).toMatchObject({ pathogenId: 'influenza', population: 5000, immunePct: 10, days: 60, runs: 5, seed: 7 });
    expect(lab().toConfig().initialImmune).toBe(500);
    expect(lab().result().summary).toEqual(runEnsemble(lab().toConfig(), { runs: 5 }).summary);
    expect(page.querySelectorAll('.kpi')).toHaveLength(5);
  });

  it('survives a broken link', async () => {
    await open({ s: 'broken' });
    expect(toast()).toBe(t('lab.badLink'));
    expect(lab().form.valid).toBe(true);
  });

  it('puts the same scenario in the link it shares', async () => {
    await open();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await click(t('lab.share'));
    vi.unstubAllGlobals();
    const link = new URL(writeText.mock.calls[0][0]);
    expect(decodeShared(link.searchParams.get('s')!)).toEqual(small);
    expect(location.search).toBe(link.search);
  });

  it('explains wrong input and does not simulate it', async () => {
    await open();
    await simulated();
    const run = vi.spyOn(lab().sim, 'run');
    lab().form.patchValue({ initialInfected: 4600 });
    await settle();
    expect(page.textContent).toContain(t('lab.errInfected'));
    lab().interventions.at(0).patchValue({ startDay: 50, endDay: 20 });
    lab().form.patchValue({ initialInfected: 10 });
    await settle();
    expect(page.textContent).toContain(t('lab.errOrder'));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(run).not.toHaveBeenCalled();
  });

  it('adds, removes and replaces measures', async () => {
    await open();
    await click(`+ ${t('iv.lockdown')}`);
    expect(lab().form.getRawValue().interventions.at(-1)).toMatchObject({ type: 'lockdown', startDay: 20, endDay: 60 });
    await click(`${t('lab.remove')}: ${t('iv.masks')}`);
    expect(page.querySelectorAll('.measure')).toHaveLength(1);
    await click(t('quick.early'));
    expect(lab().form.getRawValue().interventions.map((iv: any) => iv.type)).toEqual(['masks', 'distancing']);
    await click(t('quick.none'));
    expect(page.textContent).toContain(t('lab.noMeasures'));
  });

  it('chooses a disease with the keyboard, like a radio group', async () => {
    await open();
    const radios = [...page.querySelectorAll<HTMLElement>('[role="radio"]')];
    const press = async (key: string) => {
      page.querySelector('[role="radio"][tabindex="0"]')!.dispatchEvent(new KeyboardEvent('keydown', { key }));
      await settle(1);
      return radios.findIndex((r) => r.getAttribute('aria-checked') === 'true');
    };
    expect(await press('Home')).toBe(0);
    expect(await press('ArrowLeft')).toBe(radios.length - 1);
    expect(await press('ArrowRight')).toBe(0);
    expect(await press('ArrowDown')).toBe(1);
    expect(await press('End')).toBe(radios.length - 1);
    expect(await press('x')).toBe(radios.length - 1);
    expect(page.querySelectorAll('[role="radio"][tabindex="0"]')).toHaveLength(1);
  });

  it('compares at most three pinned scenarios', async () => {
    await open();
    await simulated();
    const labels = () => lab().pinned().map((p: any) => p.label);
    for (let i = 0; i < 4; i++) await click(t('lab.pin'));
    expect(toast()).toBe(t('lab.pinFull'));
    expect(labels()).toEqual(['A', 'B', 'C']);
    page.querySelectorAll<HTMLButtonElement>('.pin .icon-btn')[1].click();
    await settle();
    await click(t('lab.pin'));
    expect(labels()).toEqual(['A', 'C', 'B']);
  });

  it('exports the days as CSV', async () => {
    await open();
    await simulated();
    let blob!: Blob;
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => ((blob = b as Blob), 'blob:x'));
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await click('CSV');
    // A line with the names, and days 0 to 60.
    expect((await blob.text()).trim().split('\n')).toHaveLength(62);
    expect(toast()).toBe(t('lab.exported'));
  });

  describe('with the server', () => {
    const saved = (config: unknown, name = 'Mine') => ({
      id: '1',
      name,
      shareCode: 'abcd1234',
      pathogen: 'influenza',
      config,
      createdAt: '2026-12-29T10:00:00Z',
    });
    const save = () => {
      lab().saveToServer('Mine');
      const post = http.expectOne(`${API}/scenarios`);
      post.flush(saved(post.request.body.config));
      return { sent: post.request.body, run: http.expectOne(`${API}/scenarios/1/run?runs=5`) };
    };

    it('saves the scenario and checks that the server gets the same numbers', async () => {
      await open();
      await simulated();
      const { sent, run } = save();
      expect(sent).toMatchObject({ name: 'Mine', pathogen: 'influenza', config: { population: 5000, seed: 7 } });
      expect(lab().serverCheck()).toBe('running');
      run.flush({ summary: runEnsemble(sent.config, { runs: 5 }).summary });
      await settle();
      expect(lab().serverCheck()).toBe('same');
      expect(location.search).toBe('?id=abcd1234');
      expect(lab().myScenarios.items().map((s: any) => s.name)).toEqual(['Mine']);
    });

    it('says when the server got something else', async () => {
      await open();
      await simulated();
      const { sent, run } = save();
      run.flush({ summary: runEnsemble({ ...sent.config, seed: 8 }, { runs: 5 }).summary });
      await settle();
      expect(lab().serverCheck()).toBe('different');
    });

    it('opens a saved scenario from its short link', async () => {
      await open({ id: 'abcd1234' });
      const measure = { type: 'schools', startDay: 3, endDay: 9 };
      const disease = { r0: 3, incubationDays: 4, infectiousDays: 6, ifr: 0.012 };
      const config = { population: 20_000, initialInfected: 4, initialImmune: 5000, days: 90, seed: 5, disease };
      http.expectOne(`${API}/scenarios/abcd1234`).flush(saved({ ...config, interventions: [{ id: 'x', ...measure }] }, 'Town'));
      await settle();
      expect(lab().toConfig()).toMatchObject({ ...config, interventions: [measure] });
      expect(toast()).toContain('Town');
    });

    it.each([
      [404, 'saved.notFound'],
      [500, 'saved.offline'],
    ])('explains why a link does not open (%i)', async (status, key) => {
      await open({ id: 'gone' });
      http.expectOne(`${API}/scenarios/gone`).flush(null, { status, statusText: 'x' });
      expect(toast()).toBe(t(key));
    });

    it('deletes a scenario, and forgets one that is already gone', async () => {
      await open();
      const ref = { id: '1', name: 'Mine', shareCode: 'abcd1234', createdAt: '2026-12-29T10:00:00Z' };
      const leftAfter = (status: number) => {
        lab().myScenarios.add(ref);
        lab().removeSaved(ref);
        http.expectOne(`${API}/scenarios/1`).flush(null, { status, statusText: 'x' });
        return lab().myScenarios.items().length;
      };
      expect(leftAfter(204)).toBe(0);
      expect(leftAfter(404)).toBe(0);
      expect(leftAfter(403)).toBe(1);
      expect(toast()).toBe(t('saved.notOwner'));
    });
  });

  it('sets the population with a button and rolls a new seed', async () => {
    await open();
    await click('Skopje');
    expect(lab().form.getRawValue().population).toBeGreaterThan(500_000);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    await click(t('lab.newSeed'));
    expect(lab().form.getRawValue().seed).toBe(50_000);
  });

  it('does not save wrong input, and says when the server is away', async () => {
    await open();
    lab().form.controls.population.setValue(1);
    lab().saveToServer('Mine');
    http.expectNone(`${API}/scenarios`);
    expect(toast()).toBe(t('lab.fixErrors'));

    lab().form.controls.population.setValue(5000);
    lab().saveToServer('Mine');
    expect(lab().saving()).toBe(true);
    http.expectOne(`${API}/scenarios`).error(new ProgressEvent('error'));
    expect(lab().saving()).toBe(false);
    expect(toast()).toBe(t('saved.offline'));
    expect(lab().myScenarios.items()).toEqual([]);
  });

  it('says when the PDF could not be made, and lets you try again', async () => {
    await open();
    await simulated();
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    await lab().exportPdf();
    expect(toast()).toBe(t('pdf.failed'));
    expect(lab().exporting()).toBe(false);
    vi.unstubAllGlobals();
  });

  it('counts immune people as whole persons', () => {
    expect(immuneCount(1001, 10)).toBe(100);
  });
});
