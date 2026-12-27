import {
  ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, viewChild
} from '@angular/core';
import {
  BarController, BarElement, CategoryScale, Chart, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip
} from 'chart.js';
import { Formatter } from '../format';

Chart.register(
  BarController, BarElement, CategoryScale, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip
);

Chart.defaults.font.family = "'Inter Variable', system-ui, sans-serif";

export interface ChartSeries {
  label: string;
  data: number[];
  color?: string;
}

/** Validated for colour-blind readers and for contrast on white. A series keeps its colour everywhere. */
export const chartColors = { income: '#1d5fd1', expense: '#d9772b', neutral: '#8b95a5' } as const;

/** One look for every chart: thin marks, quiet axes, a tooltip, and the same data as a hidden table. */
@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (series().length > 1) {
      <div class="legend" aria-hidden="true">
        @for (item of series(); track item.label) {
          <span><i [style.background]="colorOf(item)"></i>{{ item.label }}</span>
        }
      </div>
    }
    <div class="plot" [style.height.px]="height()"><canvas #canvas aria-hidden="true"></canvas></div>
    <table class="sr-only">
      <caption>{{ name() }}</caption>
      <tr><td></td>@for (item of series(); track item.label) {<th scope="col">{{ item.label }}</th>}</tr>
      @for (label of labels(); track $index; let row = $index) {
        <tr><th scope="row">{{ label }}</th>@for (item of series(); track item.label) {<td>{{ format(item.data[row]) }}</td>}</tr>
      }
    </table>
  `,
  styles: `
    :host { display: block; position: relative; min-width: 0; }
    .plot { position: relative; }
    .legend { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 12px; color: var(--muted); font-size: 13px; }
    .legend span { display: inline-flex; align-items: center; gap: 6px; }
    .legend i { width: 10px; height: 10px; border-radius: 3px; }
  `
})
export class ChartComponent {
  private readonly formatter = inject(Formatter);
  readonly name = input.required<string>();
  readonly type = input<'bar' | 'line'>('bar');
  readonly labels = input.required<string[]>();
  readonly series = input.required<ChartSeries[]>();
  /** Without a currency, values are percentages. */
  readonly currency = input<string>();
  readonly horizontal = input(false);
  readonly height = input(240);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart;

  private readonly config = computed(() => {
    const line = this.type() === 'line';
    const valueAxis = {
      border: { display: false },
      grid: { color: '#eef0f3' },
      ticks: { color: '#5b6472', maxRotation: 0, autoSkipPadding: 12, maxTicksLimit: 5, callback: (value: string | number) => this.format(Number(value), true) }
    };
    const labelAxis = {
      border: { display: false },
      grid: { display: false },
      ticks: { color: '#5b6472', maxRotation: 0, autoSkip: !this.horizontal(), autoSkipPadding: 16 }
    };
    return {
      type: this.type(),
      data: {
        labels: this.labels(),
        datasets: this.series().map((item) => ({
          label: item.label,
          data: item.data,
          backgroundColor: line ? `${this.colorOf(item)}14` : this.colorOf(item),
          ...(line
            ? { borderColor: this.colorOf(item), borderWidth: 2, pointRadius: item.data.length > 1 ? 0 : 4, pointHoverRadius: 5, fill: true }
            : { borderRadius: 4, maxBarThickness: 20, categoryPercentage: 0.6, barPercentage: 0.85 })
        }))
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false as const,
        indexAxis: this.horizontal() ? ('y' as const) : ('x' as const),
        interaction: { mode: 'index' as const, axis: this.horizontal() ? ('y' as const) : ('x' as const), intersect: false },
        plugins: {
          tooltip: {
            backgroundColor: '#14181f',
            padding: 10,
            cornerRadius: 8,
            boxPadding: 4,
            callbacks: {
              label: (item: { dataset: { label?: string }; raw: unknown }) =>
                ` ${item.dataset.label}: ${this.format(Number(item.raw))}`
            }
          }
        },
        scales: this.horizontal() ? { x: valueAxis, y: labelAxis } : { x: labelAxis, y: valueAxis }
      }
    };
  });

  constructor() {
    effect(() => {
      const config = this.config();
      this.chart?.destroy();
      this.chart = new Chart(this.canvas().nativeElement, config);
    });
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }

  colorOf(series: ChartSeries): string {
    return series.color ?? chartColors.income;
  }

  format(value: number, whole = false): string {
    const currency = this.currency();
    return currency ? this.formatter.money(value, currency, whole) : this.formatter.percent(value);
  }
}
