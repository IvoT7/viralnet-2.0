import { TestBed } from '@angular/core/testing';
import { CHART_COLORS } from './theme';
import { ColorScheme } from './color-scheme';

describe('ColorScheme (light/dark theme)', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('starts dark, toggles to light and remembers the choice', () => {
    const scheme = TestBed.inject(ColorScheme);
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');

    scheme.toggle();
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('viralnet-theme')).toBe('light');
    expect(scheme.chartColors()).toBe(CHART_COLORS.light);
  });

  it('keeps dark-only pages dark without forgetting the choice', () => {
    localStorage.setItem('viralnet-theme', 'light');
    const scheme = TestBed.inject(ColorScheme);
    scheme.forceDark.set(true);
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(scheme.scheme()).toBe('light');

    scheme.forceDark.set(false);
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('light');
  });
});
