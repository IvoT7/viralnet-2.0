import { TestBed } from '@angular/core/testing';
import { CHART_COLORS } from './theme';
import { ColorScheme } from './color-scheme';

describe('ColorScheme (light/dark theme) (NFR-03)', () => {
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

  it('starts light when light was chosen before', () => {
    localStorage.setItem('viralnet-theme', 'light');
    const scheme = TestBed.inject(ColorScheme);
    TestBed.tick();
    expect(scheme.scheme()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(scheme.chartColors()).toBe(CHART_COLORS.light);
  });
});
