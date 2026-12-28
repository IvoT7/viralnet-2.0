import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, model, output, viewChild } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/pipes';

const KEY = 'viralnet.guide';

/** The parts of the Command Center the guide explains, in this order. */
export const GUIDE_STEPS = ['goal', 'measures', 'money', 'map', 'speed'] as const;
export type GuideTarget = (typeof GUIDE_STEPS)[number];

/** True when this browser has already shown the guide (or skipped it). */
export function guideSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === 'seen';
  } catch {
    return false;
  }
}

export function rememberGuide(): void {
  try {
    localStorage.setItem(KEY, 'seen');
  } catch {
    // A browser that blocks storage shows the guide in every first game of a visit.
  }
}

/**
 * The short guide of the first game: five cards. The page marks the part a card talks about
 * (`target`), and everything stays clickable, so you can try a measure while you read about it.
 */
@Component({
  selector: 'vn-guide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <section #card class="card panel" role="dialog" aria-labelledby="guide-title" aria-describedby="guide-text" tabindex="-1">
      <div aria-live="polite">
        <p class="step mono">{{ 'guide.step' | t: { step: index() + 1, total: steps.length } }}</p>
        <h2 id="guide-title">{{ 'guide.' + target() + '.title' | t }}</h2>
        <p id="guide-text">{{ 'guide.' + target() + '.text' | t }}</p>
      </div>
      <div class="actions">
        @if (!last()) {
          <button type="button" class="btn btn-sm btn-ghost" (click)="closed.emit()">{{ 'guide.skip' | t }}</button>
        }
        <span class="space"></span>
        @if (index() > 0) {
          <button type="button" class="btn btn-sm" (click)="go(-1)">{{ 'guide.back' | t }}</button>
        }
        <button type="button" class="btn btn-sm btn-primary" (click)="last() ? closed.emit() : go(1)">
          {{ (last() ? 'guide.play' : 'guide.next') | t }}
        </button>
      </div>
    </section>
  `,
  styles: `
    :host { position: absolute; left: 0; right: 0; bottom: 96px; z-index: 20; display: grid; justify-items: center; pointer-events: none; }
    .card { pointer-events: auto; width: min(440px, calc(100% - 24px)); padding: 16px 18px; background: var(--panel-raised); border-color: var(--accent); outline: none; }
    .step { margin: 0; font-size: 12px; color: var(--text-2); }
    h2 { margin: 4px 0 6px; font-size: 18px; }
    #guide-text { margin: 0; font-size: 14px; line-height: 1.5; color: var(--text-2); }
    .actions { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
    .space { flex: 1; }
    @media (max-width: 900px) {
      :host { position: fixed; bottom: 12px; }
    }
  `,
  host: { '(document:keydown.escape)': 'closed.emit()' },
})
export class Guide {
  readonly target = model.required<GuideTarget | null>();
  readonly closed = output<void>();

  protected readonly steps = GUIDE_STEPS;
  protected readonly index = computed(() => Math.max(0, GUIDE_STEPS.indexOf(this.target() ?? 'goal')));
  protected readonly last = computed(() => this.index() === GUIDE_STEPS.length - 1);
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');

  constructor() {
    afterNextRender(() => this.card().nativeElement.focus({ preventScroll: true }));
  }

  protected go(by: 1 | -1): void {
    this.target.set(GUIDE_STEPS[this.index() + by]);
  }
}
