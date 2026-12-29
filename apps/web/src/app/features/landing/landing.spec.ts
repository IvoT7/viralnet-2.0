import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { settle } from '../../../testing/settle';
import { routes } from '../../app.routes';
import { I18n } from '../../core/i18n/i18n';
import { HeroSim } from './hero-sim';
import { Landing } from './landing';

describe('Home page', () => {
  const frames: FrameRequestCallback[] = [];
  /** A canvas context where every method does nothing. */
  const context = new Proxy({}, { get: () => () => ({ addColorStop: () => undefined }), set: () => true });

  beforeEach(() => {
    frames.length = 0;
    const Observer = class {
      observe = () => undefined;
      disconnect = () => undefined;
    };
    vi.stubGlobal('ResizeObserver', Observer);
    vi.stubGlobal('IntersectionObserver', Observer);
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['mk', 'en'] as const)('has all its texts and only links to pages that exist (%s)', async (lang) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(I18n).set(lang);
    const page = TestBed.createComponent(Landing).nativeElement as HTMLElement;
    await settle();
    expect(page.querySelectorAll('h1')).toHaveLength(1);
    // A missing translation shows its key, like "mode.lab.title".
    expect(page.textContent).not.toMatch(/\b(hero|mode|modes|phase\d?|team|audience|state|title)\.[a-z]\w*/);
    const known = routes.map((r) => `/${r.path}`);
    const links = [...page.querySelectorAll('a')].map((a) => a.getAttribute('href')!).filter((href) => href.startsWith('/'));
    expect(links.length).toBeGreaterThan(4);
    for (const link of links) expect(known).toContain(link);
  });

  it('the animation never loses a dot', () => {
    const fixture = TestBed.createComponent(HeroSim);
    const totals: number[] = [];
    fixture.componentInstance.counts.subscribe((c) => totals.push(c.S + c.E + c.I + c.R));
    TestBed.tick();
    for (let now = 0; now < 20_000; now += 50) frames.splice(0).forEach((run) => run(now));
    expect(totals.length).toBeGreaterThan(20);
    expect(new Set(totals).size).toBe(1);
    expect(totals[0]).toBeGreaterThanOrEqual(120);
  });
});
