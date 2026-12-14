import { DestroyRef, Directive, effect, ElementRef, inject, input, untracked } from '@angular/core';
import { I18n, type NumberStyle } from '../core/i18n/i18n';
import { prefersReducedMotion } from '../core/theme';

/**
 * <span [vnCountUp]="peak" format="compact"></span>
 * Animates a number from its previous value to the new one.
 */
@Directive({ selector: '[vnCountUp]' })
export class CountUpDirective {
  readonly vnCountUp = input.required<number>();
  readonly format = input<NumberStyle>('int');
  readonly duration = input(700);

  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly i18n = inject(I18n);
  private current = 0;
  private frame = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
    effect(() => {
      const target = this.vnCountUp();
      const style = this.format();
      this.i18n.locale(); // re-format when the language changes
      untracked(() => this.animate(target, style));
    });
  }

  private animate(target: number, style: NumberStyle): void {
    cancelAnimationFrame(this.frame);
    const from = this.current;
    const render = (value: number) => (this.el.nativeElement.textContent = this.i18n.format(value, style));
    if (prefersReducedMotion() || !Number.isFinite(target) || from === target) {
      this.current = target;
      render(target);
      return;
    }
    const start = performance.now();
    const ms = this.duration();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      this.current = from + (target - from) * eased;
      render(this.current);
      if (p < 1) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
}
