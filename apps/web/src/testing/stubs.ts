import { Component, input, output } from '@angular/core';
import type { ChartOptions } from '../app/shared/chart';

/** ECharts draws on a canvas, which jsdom doesn't have; the stub only keeps the options. */
@Component({ selector: 'vn-chart', template: '' })
export class ChartStub {
  readonly options = input.required<ChartOptions>();
  readonly label = input('');
  toPng(): string | undefined {
    return undefined;
  }
}

/** deck.gl needs WebGL; the stub lets a test "click" a city. */
@Component({ selector: 'vn-map-view', template: '' })
export class MapStub {
  readonly cities = input<{ id: string }[]>([]);
  readonly tick = input(0);
  readonly selectedId = input<string | null>(null);
  readonly lang = input('mk');
  readonly travel = input(1);
  readonly citySelect = output<string | null>();
}

/** Finds a button by the text on it. */
export function button(page: HTMLElement, text: string): HTMLButtonElement {
  const found = [...page.querySelectorAll('button')].find((b) => b.textContent?.includes(text) || b.getAttribute('aria-label') === text);
  if (!found) throw new Error(`No button "${text}"`);
  return found;
}
