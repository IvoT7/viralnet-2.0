import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Deck } from '@deck.gl/core';
import { CITIES, createWorld, getPathogen } from '@viralnet/engine';
import { settle } from '../../../testing/settle';
import { ColorScheme } from '../../core/color-scheme';
import { I18n } from '../../core/i18n/i18n';
import { MAP_COLORS } from '../../core/theme';
import { MapView3d } from './map-view';

/** jsdom has no WebGL, so nothing is drawn: the layers only keep what they were asked to draw. */
vi.mock('@deck.gl/core', () => ({ Deck: vi.fn(), MapView: vi.fn() }));
vi.mock('@deck.gl/layers', () => {
  class Layer {
    constructor(readonly props: Record<string, unknown>) {}
  }
  return { ColumnLayer: Layer, GeoJsonLayer: Layer, LineLayer: Layer, ScatterplotLayer: Layer, TextLayer: Layer };
});

const RED = [255, 61, 90];

describe('Map of the Command Center (FR-08)', () => {
  let fixture: ComponentFixture<MapView3d>;
  let props: any;
  let picked: (string | null)[];
  const finalize = vi.fn();
  let frames: ((now: number) => void)[];

  const cities = (change: Record<string, object> = {}) =>
    createWorld({ disease: getPathogen('covid19'), originCityId: 'skopje', initialInfected: 0 }).cities.map((c) => ({ ...c, ...change[c.id] }));

  async function open(inputs: Record<string, unknown> = {}, webgl = true) {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue((webgl ? { getExtension: () => null } : null) as never);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    TestBed.inject(I18n).set('en');
    fixture = TestBed.createComponent(MapView3d);
    for (const [name, value] of Object.entries({ cities: cities(), lang: 'en', ...inputs })) fixture.componentRef.setInput(name, value);
    picked = [];
    fixture.componentInstance.citySelect.subscribe((id) => picked.push(id));
    await settle();
  }
  /** Draws one frame and returns the layers by their id. */
  const draw = (seconds = 0): any => {
    TestBed.tick();
    // Angular also waits for frames, so all of them run, like in a browser.
    for (const run of frames.splice(0)) run(seconds * 1000);
    return Object.fromEntries(props.layers.map((l: any) => [l.props.id, l.props]));
  };
  const point = (layer: any, id: string) => layer.data.find((p: any) => p.city.id === id);

  beforeEach(() => {
    localStorage.clear();
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (run: (now: number) => void) => frames.push(run));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined }));
    finalize.mockReset();
    vi.mocked(Deck)
      .mockReset()
      .mockImplementation(function (first: any) {
        props = { ...first };
        return { setProps: (next: object) => Object.assign(props, next), finalize } as never;
      } as never);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('draws every city with its name, and the higher the more people are sick', async () => {
    await open({ cities: cities({ bitola: { I: 400 }, ohrid: { I: 10_000 } }) });
    const { columns, labels } = draw();
    expect(columns.data).toHaveLength(CITIES.length);
    const height = (id: string) => columns.getElevation(point(columns, id));
    expect(height('skopje')).toBeLessThan(height('bitola'));
    expect(height('bitola')).toBeLessThan(height('ohrid'));
    expect(labels.getText(point(labels, 'ohrid'))).toBe('Ohrid');

    fixture.componentRef.setInput('lang', 'mk');
    const macedonian = draw().labels;
    expect(macedonian.getText(point(macedonian, 'ohrid'))).toBe('Охрид');
  });

  it('goes from blue to amber to red with the share of people who are sick', async () => {
    const share = (id: string, part: number) => ({ [id]: { I: CITIES.find((c) => c.id === id)!.population * part } });
    await open({ cities: cities({ ...share('bitola', 0.012), ...share('ohrid', 0.03), ...share('stip', 0.5) }) });
    const { columns } = draw();
    const color = (id: string) => columns.getFillColor(point(columns, id)).slice(0, 3);
    const [blue, amber, red] = ['skopje', 'bitola', 'ohrid'].map(color);
    expect(blue[2]).toBeGreaterThan(blue[0]);
    expect(amber[0]).toBeGreaterThan(amber[2]);
    expect(red[0]).toBeGreaterThan(red[1] * 2);
    // More than that can not be redder.
    expect(color('stip')).toEqual(red);
  });

  it('pulses only where the hospitals are full, and marks the chosen city', async () => {
    await open({ cities: cities({ tetovo: { overloaded: true } }), selectedId: 'ohrid' });
    const { pulses, footprints, labels } = draw(1);
    expect(pulses.data.map((p: any) => p.city.id)).toEqual(['tetovo']);
    const { selected } = MAP_COLORS[TestBed.inject(ColorScheme).scheme()];
    for (const color of [footprints.getLineColor, labels.getColor]) {
      expect(color(point(footprints, 'ohrid'))).toEqual(selected);
      expect(color(point(footprints, 'tetovo'))).not.toEqual(selected);
    }
    expect(footprints.getLineWidth(point(footprints, 'ohrid'))).toBeGreaterThan(footprints.getLineWidth(point(footprints, 'tetovo')));
  });

  it('shows fewer travellers when travel is limited, and red ones only from sick cities', async () => {
    await open();
    const free = draw(2).travellers;
    expect(free.data.some((x: any) => x.infected)).toBe(false);
    for (const { position } of free.data) {
      expect(position[0]).toBeGreaterThan(20.4);
      expect(position[0]).toBeLessThan(23.1);
      expect(position[1]).toBeGreaterThan(40.8);
      expect(position[1]).toBeLessThan(42.4);
    }

    fixture.componentRef.setInput('travel', 0.2);
    const limited = draw(2);
    expect(limited.travellers.data.length * 3).toBe(free.data.length);

    fixture.componentRef.setInput('cities', cities(Object.fromEntries(CITIES.map((c) => [c.id, { I: c.population / 10 }]))));
    const sick = draw(2).travellers;
    expect(sick.data.every((x: any) => x.infected)).toBe(true);
    expect(sick.getFillColor(sick.data[0]).slice(0, 3)).toEqual(RED);
  });

  it('adds the borders and the lakes when their file has arrived', async () => {
    await open();
    expect(draw().country).toBeUndefined();
    const feature = (role: string) => ({ properties: { role } });
    TestBed.inject(HttpTestingController)
      .expectOne('data/mk-region.geo.json')
      .flush({ type: 'FeatureCollection', features: [feature('nb'), feature('nb'), feature('mk'), feature('lake')] });
    const { neighbours, country, lakes } = draw();
    expect([neighbours, country, lakes].map((l) => l.data.length)).toEqual([2, 1, 1]);
  });

  it('follows the theme while the game runs', async () => {
    await open();
    const scheme = TestBed.inject(ColorScheme);
    const before = scheme.scheme();
    const colorNow = () => {
      const { labels } = draw();
      return labels.getColor(point(labels, 'ohrid'));
    };
    expect(colorNow()).toEqual(MAP_COLORS[before].label);
    scheme.toggle();
    expect(scheme.scheme()).not.toBe(before);
    expect(colorNow()).toEqual(MAP_COLORS[scheme.scheme()].label);
  });

  it('tells which city was clicked, or none, and explains it under the mouse', async () => {
    await open({ cities: cities({ ohrid: { I: 1234, D: 5 } }) });
    const { columns } = draw();
    props.onClick({ object: point(columns, 'ohrid') });
    props.onClick({ object: undefined });
    expect(picked).toEqual(['ohrid', null]);

    expect(props.getTooltip({ object: undefined })).toBeNull();
    const { html } = props.getTooltip({ object: point(columns, 'ohrid') });
    expect(html).toContain('Ohrid');
    expect(html).toContain('1,234');
    expect(html).toContain('5 deaths');
    fixture.componentRef.setInput('lang', 'mk');
    expect(props.getTooltip({ object: point(columns, 'ohrid') }).html).toContain('1.234');

    expect(props.getCursor({ isHovering: false, isDragging: false })).toBe('grab');
    expect(props.getCursor({ isHovering: true, isDragging: false })).toBe('pointer');
    expect(props.getCursor({ isHovering: true, isDragging: true })).toBe('grabbing');
  });

  it('stands still for people who asked for less motion', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined }));
    await open();
    const first = draw(1).travellers.data.map((x: any) => x.position);
    expect(draw(9).travellers.data.map((x: any) => x.position)).toEqual(first);
  });

  it('gives the graphics card back when the page closes', async () => {
    await open();
    fixture.destroy();
    expect(finalize).toHaveBeenCalledOnce();
    expect(cancelAnimationFrame).toHaveBeenCalled();
  });

  describe('when it can not be drawn', () => {
    const message = () => (fixture.nativeElement as HTMLElement).querySelector('.map-failed')?.textContent;

    it('says so without WebGL2, and does not even try', async () => {
      await open({}, false);
      expect(message()).toContain('no WebGL2');
      expect(Deck).not.toHaveBeenCalled();
      fixture.destroy();
    });

    it('says so when the map stops working', async () => {
      await open();
      expect(message()).toBeUndefined();
      props.onError(new Error('context lost'));
      await settle();
      expect(message()).toContain('no WebGL2');
    });

    it('says so when the map can not start', async () => {
      vi.mocked(Deck).mockImplementation(function () {
        throw new Error('no graphics card');
      } as never);
      await open();
      expect(message()).toContain('no WebGL2');
    });
  });
});
