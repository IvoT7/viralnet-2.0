import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18n } from '../core/i18n/i18n';
import { CountUpDirective } from './count-up.directive';
import { RevealDirective } from './reveal.directive';
import { Toasts, ToastService } from './toast';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Toasts', () => {
  beforeEach(() => vi.useFakeTimers());

  it('shows at most three and removes each one after its time', () => {
    const toasts = TestBed.inject(ToastService);
    for (const text of ['a', 'b', 'c', 'd']) toasts.show(text, 'info', text === 'd' ? 5000 : 1000);
    expect(toasts.toasts().map((t) => t.text)).toEqual(['b', 'c', 'd']);
    vi.advanceTimersByTime(1000);
    expect(toasts.toasts().map((t) => t.text)).toEqual(['d']);
    vi.advanceTimersByTime(4000);
    expect(toasts.toasts()).toEqual([]);
  });

  it('are read out loud by a screen reader and go away with a click', () => {
    const fixture = TestBed.createComponent(Toasts);
    TestBed.inject(ToastService).show('Saved', 'success');
    TestBed.tick();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[role="status"]')!.getAttribute('aria-live')).toBe('polite');
    const toast = el.querySelector<HTMLButtonElement>('.toast-success')!;
    expect(toast.textContent).toContain('Saved');
    toast.click();
    TestBed.tick();
    expect(el.querySelector('.toast')).toBeNull();
  });
});

@Component({ imports: [CountUpDirective], template: `<b [vnCountUp]="value()" [duration]="1000"></b>` })
class Counter {
  readonly value = signal(0);
}

describe('vnCountUp', () => {
  function open(reducedMotion: boolean) {
    vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    vi.spyOn(performance, 'now').mockReturnValue(0);
    TestBed.inject(I18n).set('en');
    const fixture = TestBed.createComponent(Counter);
    TestBed.tick();
    // Angular waits for frames too, so run everything that is waiting.
    const frame = (now: number) => frames.splice(0).forEach((run) => run(now));
    return { fixture, frame, text: () => (fixture.nativeElement as HTMLElement).textContent!.trim() };
  }
  afterEach(() => vi.restoreAllMocks());

  it('counts to the new number and stops exactly there', () => {
    const { fixture, frame, text } = open(false);
    fixture.componentInstance.value.set(800);
    TestBed.tick();
    frame(500);
    expect(Number(text())).toBeGreaterThan(400);
    expect(Number(text())).toBeLessThan(800);
    frame(1000);
    expect(text()).toBe('800');
    frame(1500);
    expect(text()).toBe('800');
  });

  it('shows the number at once with reduced motion', () => {
    const { fixture, text } = open(true);
    fixture.componentInstance.value.set(800);
    TestBed.tick();
    expect(text()).toBe('800');
  });
});

@Component({ imports: [RevealDirective], template: `<p vnReveal [revealDelay]="80">Hello</p>` })
class Revealed {}

describe('vnReveal', () => {
  const show = () => {
    const fixture = TestBed.createComponent(Revealed);
    TestBed.tick();
    return (fixture.nativeElement as HTMLElement).querySelector('p')!;
  };

  it('shows the text when it scrolls into view, once', () => {
    let seen!: (entries: { isIntersecting: boolean }[]) => void;
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: typeof seen) {
        seen = callback;
      }
      observe = vi.fn();
      disconnect = disconnect;
    });
    const p = show();
    expect(p.style.transitionDelay).toBe('80ms');
    seen([{ isIntersecting: false }]);
    expect(p.classList).not.toContain('revealed');
    seen([{ isIntersecting: true }]);
    expect(p.classList).toContain('revealed');
    expect(disconnect).toHaveBeenCalled();
  });

  it('never hides the text in a browser without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    expect(show().classList).toContain('revealed');
  });
});
