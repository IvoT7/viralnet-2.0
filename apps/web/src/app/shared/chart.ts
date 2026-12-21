import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { BarChart, LineChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TooltipComponent,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { prefersReducedMotion } from '../core/theme';

echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  DataZoomComponent,
  CanvasRenderer,
]);

export type ChartOptions = echarts.EChartsCoreOption;

/**
 * Thin Angular wrapper around Apache ECharts (only the parts we use, so the
 * bundle stays small). Pass new options and the chart animates to them
 * (no animation when the visitor asked the system for reduced motion).
 */
@Component({
  selector: 'vn-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #host class="chart-host" role="img" [attr.aria-label]="label()"></div>`,
  styles: `
    :host { display: block; position: relative; }
    .chart-host { position: absolute; inset: 0; }
  `,
})
export class Chart {
  readonly options = input.required<ChartOptions>();
  readonly label = input('');

  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private chart?: echarts.ECharts;
  private readonly still = prefersReducedMotion();

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.host().nativeElement;
      this.chart = echarts.init(el, undefined, { renderer: 'canvas' });
      this.chart.setOption(this.withMotion(this.options()), true);
      const observer = new ResizeObserver(() => this.chart?.resize());
      observer.observe(el);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        this.chart?.dispose();
      });
    });

    effect(() => {
      const options = this.withMotion(this.options());
      // replaceMerge keeps animations for series that stay (matched by id) and drops the rest.
      this.chart?.setOption(options, { replaceMerge: ['series'], lazyUpdate: true });
    });
  }

  private withMotion(options: ChartOptions): ChartOptions {
    return this.still ? { ...options, animation: false } : options;
  }

  /** The chart as a PNG data URL (used by the PDF export), or undefined before the first render. */
  toPng(background = '#0a0f17'): string | undefined {
    return this.chart?.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: background });
  }
}
