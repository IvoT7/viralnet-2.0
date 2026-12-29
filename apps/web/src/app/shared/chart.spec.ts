import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { init } from 'echarts/core';
import { settle } from '../../testing/settle';
import { Chart } from './chart';

vi.mock('echarts/core', () => ({ use: vi.fn(), init: vi.fn() }));

@Component({ imports: [Chart], template: `<vn-chart [options]="options()" label="Infected per day" />` })
class Page {
  readonly options = signal({ series: [{ id: 'a' }] });
  readonly chart = viewChild.required(Chart);
}

// The first test loads ECharts, which takes a few seconds on a slow computer.
describe('vn-chart', { timeout: 25_000 }, () => {
  const echarts = { setOption: vi.fn(), resize: vi.fn(), dispose: vi.fn(), getDataURL: vi.fn(() => 'data:image/png;base64,x') };
  let resized: () => void;

  async function open(reducedMotion = false) {
    vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    });
    const fixture = TestBed.createComponent(Page);
    TestBed.tick();
    await vi.waitFor(() => expect(echarts.setOption).toHaveBeenCalled(), { timeout: 20_000 });
    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(init).mockReturnValue(echarts as never);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is a picture with a name for a screen reader', async () => {
    const fixture = await open();
    const host = (fixture.nativeElement as HTMLElement).querySelector('[role="img"]')!;
    expect(host.getAttribute('aria-label')).toBe('Infected per day');
  });

  it('draws, follows new options and the size, and cleans up', async () => {
    const fixture = await open();
    fixture.componentInstance.options.set({ series: [{ id: 'b' }] });
    await settle();
    expect(echarts.setOption).toHaveBeenLastCalledWith({ series: [{ id: 'b' }] }, expect.objectContaining({ replaceMerge: ['series'] }));
    resized();
    expect(echarts.resize).toHaveBeenCalled();
    expect(fixture.componentInstance.chart().toPng('#fff')).toContain('data:image/png');
    fixture.destroy();
    expect(echarts.dispose).toHaveBeenCalled();
  });

  it('does not animate with reduced motion', async () => {
    await open(true);
    expect(echarts.setOption.mock.calls[0][0]).toMatchObject({ animation: false });
  });
});
