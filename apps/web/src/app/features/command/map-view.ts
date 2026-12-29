import { HttpClient } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Deck, MapView, type PickingInfo } from '@deck.gl/core';
import { ColumnLayer, GeoJsonLayer, LineLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import { CITIES, type City, type CityState, topConnections } from '@viralnet/engine';
import { ColorScheme } from '../../core/color-scheme';
import { formatMk, type Lang } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/pipes';
import { hexToRgb, MAP_COLORS, prefersReducedMotion, STATE_COLORS } from '../../core/theme';

type RGBA = [number, number, number, number];

interface CityPoint {
  city: City;
  state: CityState;
  prevalence: number;
}

interface Traveller {
  position: [number, number];
  infected: boolean;
}

type GeoCollection = { type: 'FeatureCollection'; features: { properties: { role: string } }[] };

const LABEL_PLACEMENT: Record<string, { anchor: 'start' | 'middle' | 'end'; offset: [number, number] }> = {
  struga: { anchor: 'end', offset: [-12, 0] },
  ohrid: { anchor: 'start', offset: [12, 4] },
  kavadarci: { anchor: 'end', offset: [-12, 0] },
  negotino: { anchor: 'start', offset: [12, 0] },
  kicevo: { anchor: 'end', offset: [-12, 0] },
  'sveti-nikole': { anchor: 'start', offset: [12, 0] },
  kocani: { anchor: 'start', offset: [12, 0] },
  stip: { anchor: 'end', offset: [-12, 0] },
};

const LINKS = topConnections(CITIES, 2);
const BLUE = hexToRgb(STATE_COLORS.S);
const AMBER = hexToRgb(STATE_COLORS.E);
const RED = hexToRgb(STATE_COLORS.I);

/** Colour for the share of a city that is currently sick: blue → amber → red. */
function prevalenceColor(p: number, alpha = 255): RGBA {
  const t = Math.min(1, p / 0.03);
  const mix = (a: number[], b: number[], k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const rgb = t < 0.4 ? mix(BLUE, AMBER, t / 0.4) : mix(AMBER, RED, (t - 0.4) / 0.6);
  return [rgb[0], rgb[1], rgb[2], alpha];
}

/** Some browsers have no WebGL2: it is switched off, or the graphics card is too old. */
function hasWebgl2(): boolean {
  const context = document.createElement('canvas').getContext('webgl2');
  // Browsers allow only a few contexts at a time, so give this one back.
  context?.getExtension('WEBGL_lose_context')?.loseContext();
  return context !== null;
}

/**
 * 3D map of Macedonia rendered with deck.gl (WebGL2): columns rise with
 * active infections, dots travel between cities, overloaded hospitals pulse.
 */
@Component({
  selector: 'vn-map-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <div #host class="map-host"></div>
    @if (failed()) {
      <p class="map-failed">{{ 'map.noWebgl' | t }}</p>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; display: block; }
    .map-host { position: absolute; inset: 0; }
    .map-failed { position: absolute; inset: 0; margin: 0; padding: 24px; display: grid; place-items: center; text-align: center; color: var(--text-2); }
  `,
})
export class MapView3d {
  readonly cities = input.required<CityState[]>();
  readonly tick = input(0);
  readonly selectedId = input<string | null>(null);
  readonly lang = input<Lang>('mk');
  readonly travel = input(1);
  readonly citySelect = output<string | null>();

  protected readonly failed = signal(false);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private readonly http = inject(HttpClient);
  private readonly scheme = inject(ColorScheme);
  private deck?: Deck<MapView>;
  private region: { neighbours: unknown[]; country: unknown[]; lakes: unknown[] } | null = null;
  private frame = 0;
  private points: CityPoint[] = [];

  constructor() {
    const destroyRef = inject(DestroyRef);

    effect(() => {
      const states = this.cities();
      this.tick();
      const byId = new Map(states.map((s) => [s.id, s]));
      this.points = CITIES.map((city) => {
        const state = byId.get(city.id)!;
        return { city, state, prevalence: state ? (state.E + state.I) / city.population : 0 };
      });
    });

    afterNextRender(() => {
      // Asked first, because deck.gl throws an error that can't be caught here when there is none.
      if (!hasWebgl2()) {
        this.failed.set(true);
        return;
      }
      const el = this.host().nativeElement;
      const narrow = el.clientWidth < 760;
      try {
        this.deck = new Deck<MapView>({
          parent: el,
          views: new MapView({ repeat: false }),
          initialViewState: {
            longitude: 21.72,
            latitude: narrow ? 41.45 : 41.52,
            zoom: narrow ? 6.7 : 7.55,
            pitch: 48,
            bearing: -10,
            minZoom: 6,
            maxZoom: 11,
          },
          controller: { dragRotate: true, touchRotate: true, inertia: true },
          getCursor: ({ isHovering, isDragging }) => (isDragging ? 'grabbing' : isHovering ? 'pointer' : 'grab'),
          getTooltip: (info) => this.tooltip(info),
          onClick: (info) => {
            const id = this.cityIdFrom(info);
            this.citySelect.emit(id);
          },
          onError: () => this.failed.set(true),
          layers: [],
        });
      } catch {
        this.failed.set(true);
        return;
      }

      this.http.get<GeoCollection>('data/mk-region.geo.json').subscribe((geo) => {
        const byRole = (role: string) => geo.features.filter((f) => f.properties.role === role);
        this.region = { neighbours: byRole('nb'), country: byRole('mk'), lakes: byRole('lake') };
      });

      const reduced = prefersReducedMotion();
      const loop = (now: number) => {
        this.deck?.setProps({ layers: this.layers(reduced ? 0 : now / 1000) });
        this.frame = requestAnimationFrame(loop);
      };
      this.frame = requestAnimationFrame(loop);

      destroyRef.onDestroy(() => {
        cancelAnimationFrame(this.frame);
        this.deck?.finalize();
      });
    });
  }

  private cityIdFrom(info: PickingInfo): string | null {
    const obj = info.object as CityPoint | undefined;
    return obj?.city?.id ?? null;
  }

  private tooltip(info: PickingInfo) {
    const p = info.object as CityPoint | undefined;
    if (!p?.city || !p.state) return null;
    const name = p.city.name[this.lang()];
    const n = (v: number) =>
      this.lang() === 'mk' ? formatMk(v) : new Intl.NumberFormat('en-US').format(Math.round(v));
    const infectedWord = this.lang() === 'mk' ? 'заразени' : 'infected';
    const deadWord = this.lang() === 'mk' ? 'починати' : 'deaths';
    const c = MAP_COLORS[this.scheme.scheme()];
    return {
      html: `<b>${name}</b><br/><span style="color:${c.tooltipInfected}">${n(p.state.I)}</span> ${infectedWord} · ${n(p.state.D)} ${deadWord}`,
      style: {
        background: c.tooltipBg,
        border: `1px solid ${c.tooltipBorder}`,
        borderRadius: '10px',
        color: c.tooltipText,
        fontFamily: 'Inter Variable, sans-serif',
        fontSize: '12px',
        padding: '8px 10px',
      },
    };
  }

  private layers(time: number) {
    const tick = this.tick();
    const selected = this.selectedId();
    const lang = this.lang();
    const points = this.points;
    // Read on every frame, so the map follows a theme switch right away.
    const theme = this.scheme.scheme();
    const c = MAP_COLORS[theme];
    const layers: unknown[] = [];

    if (this.region) {
      layers.push(
        new GeoJsonLayer({
          id: 'neighbours',
          data: this.region.neighbours as never,
          filled: true,
          stroked: true,
          getFillColor: c.land,
          getLineColor: c.landEdge,
          lineWidthMinPixels: 1,
        }),
        new GeoJsonLayer({
          id: 'country',
          data: this.region.country as never,
          filled: true,
          stroked: true,
          extruded: true,
          getElevation: 900,
          getFillColor: c.country,
          getLineColor: c.countryEdge,
          lineWidthMinPixels: 2,
          material: { ambient: 0.6, diffuse: 0.5, shininess: 8, specularColor: c.countrySpecular },
        }),
        new GeoJsonLayer({
          id: 'lakes',
          data: this.region.lakes as never,
          filled: true,
          stroked: false,
          getFillColor: c.lakes,
        }),
      );
    }

    layers.push(
      new LineLayer({
        id: 'links',
        data: LINKS,
        getSourcePosition: (l: (typeof LINKS)[number]) => [CITIES[l.from].lng, CITIES[l.from].lat, 1200],
        getTargetPosition: (l: (typeof LINKS)[number]) => [CITIES[l.to].lng, CITIES[l.to].lat, 1200],
        getColor: [...c.routes, Math.round(c.routeAlpha * Math.max(0.25, this.travel()))],
        getWidth: 1.5,
        widthUnits: 'pixels',
      }),
      new ScatterplotLayer<Traveller>({
        id: 'travellers',
        data: this.travellers(time),
        getPosition: (t) => [t.position[0], t.position[1], 1400],
        getRadius: 2.6,
        radiusUnits: 'pixels',
        getFillColor: (t) => (t.infected ? [255, 61, 90, 255] : c.traveller),
        updateTriggers: { getFillColor: theme },
      }),
      new ScatterplotLayer<CityPoint>({
        id: 'footprints',
        data: points,
        pickable: true,
        stroked: true,
        filled: true,
        getPosition: (p) => [p.city.lng, p.city.lat, 1000],
        getRadius: (p) => Math.sqrt(p.city.population) * 11,
        getFillColor: (p) => prevalenceColor(p.prevalence, 40),
        getLineColor: (p) => (p.city.id === selected ? c.selected : prevalenceColor(p.prevalence, 160)),
        getLineWidth: (p) => (p.city.id === selected ? 3 : 1.2),
        lineWidthUnits: 'pixels',
        updateTriggers: { getFillColor: tick, getLineColor: [tick, selected, theme], getLineWidth: selected },
      }),
      new ScatterplotLayer<CityPoint>({
        id: 'pulses',
        data: points.filter((p) => p.state?.overloaded),
        stroked: true,
        filled: false,
        getPosition: (p) => [p.city.lng, p.city.lat, 1100],
        getRadius: (p) => Math.sqrt(p.city.population) * 11 * (1.2 + ((time * 0.8) % 1) * 1.6),
        getLineColor: [255, 61, 90, Math.round(220 * (1 - ((time * 0.8) % 1)))],
        getLineWidth: 2,
        lineWidthUnits: 'pixels',
      }),
      new ColumnLayer<CityPoint>({
        id: 'columns',
        data: points,
        pickable: true,
        extruded: true,
        diskResolution: 20,
        radius: 2600,
        getPosition: (p) => [p.city.lng, p.city.lat],
        getElevation: (p) => 900 + Math.sqrt(p.state?.I ?? 0) * 190,
        getFillColor: (p) => prevalenceColor(p.prevalence, 235),
        material: { ambient: 0.55, diffuse: 0.6, shininess: 30, specularColor: [255, 255, 255] },
        transitions: { getElevation: 650, getFillColor: 650 },
        updateTriggers: { getElevation: tick, getFillColor: tick },
      }),
      new TextLayer<CityPoint>({
        id: 'labels',
        data: points,
        characterSet: 'auto',
        fontFamily: 'Inter Variable, Segoe UI, sans-serif',
        fontWeight: 600,
        fontSettings: { sdf: true, fontSize: 64, buffer: 6 },
        outlineWidth: 3,
        outlineColor: c.labelOutline,
        getPosition: (p) => [p.city.lng, p.city.lat, 1000],
        getText: (p) => p.city.name[lang],
        getSize: (p) => (p.city.population > 80_000 ? 14 : 12),
        getColor: (p) => (p.city.id === selected ? c.selected : c.label),
        getTextAnchor: (p) => LABEL_PLACEMENT[p.city.id]?.anchor ?? 'middle',
        getAlignmentBaseline: (p) => (LABEL_PLACEMENT[p.city.id] ? 'center' : 'top'),
        getPixelOffset: (p) => LABEL_PLACEMENT[p.city.id]?.offset ?? [0, 14],
        updateTriggers: { getText: lang, getColor: [selected, theme] },
        parameters: { depthCompare: 'always', depthWriteEnabled: false },
      }),
    );
    return layers as never;
  }

  /** Little dots moving along the busiest travel routes; red ones carry the virus. */
  private travellers(time: number): Traveller[] {
    const travel = this.travel();
    const perLink = travel < 0.5 ? 1 : 3;
    const speed = travel < 0.5 ? 0.05 : 0.12;
    const out: Traveller[] = [];
    const prevalence = this.points.map((p) => p.prevalence);
    LINKS.forEach((link, li) => {
      const a = CITIES[link.from];
      const b = CITIES[link.to];
      for (let k = 0; k < perLink; k++) {
        const reverse = k % 2 === 1;
        const f = (time * speed + k / perLink + li * 0.137) % 1;
        const from = reverse ? b : a;
        const to = reverse ? a : b;
        const sourcePrev = prevalence[reverse ? link.to : link.from] ?? 0;
        const seed = (li * 7 + k * 13) % 100;
        out.push({
          position: [from.lng + (to.lng - from.lng) * f, from.lat + (to.lat - from.lat) * f],
          infected: seed < sourcePrev * 2500,
        });
      }
    });
    return out;
  }
}
