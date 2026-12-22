import { ChangeDetectionStrategy, Component, computed, forwardRef, inject, input, signal } from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { I18n, type NumberStyle } from '../core/i18n/i18n';

let nextId = 0;

/**
 * A labelled range slider that works with Reactive Forms (custom ControlValueAccessor):
 * <vn-slider formControlName="r0" [label]="..." [min]="0.5" [max]="20" [step]="0.1" />
 */
@Component({
  selector: 'vn-slider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SliderField), multi: true }],
  template: `
    <div class="field">
      <div class="field-row">
        <label [attr.for]="id">{{ label() }}</label>
        <span class="value">{{ display() }}</span>
      </div>
      <input
        type="range"
        [id]="id"
        [min]="min()"
        [max]="max()"
        [step]="step()"
        [value]="value()"
        [attr.aria-valuetext]="display()"
        [disabled]="disabled()"
        [style.--fill]="fill()"
        (input)="onInput($event)"
        (blur)="onTouched()"
      />
      @if (hint()) {
        <span class="hint">{{ hint() }}</span>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .value { white-space: nowrap; }
    .hint { font-size: 12px; color: var(--text-3); margin-top: -2px; }
  `,
})
export class SliderField implements ControlValueAccessor {
  readonly label = input('');
  readonly min = input(0);
  readonly max = input(100);
  readonly step = input(1);
  readonly unit = input('');
  readonly format = input<NumberStyle>('int');
  readonly hint = input('');

  protected readonly id = `vn-slider-${nextId++}`;
  protected readonly value = signal(0);
  protected readonly disabled = signal(false);
  private readonly i18n = inject(I18n);

  protected readonly display = computed(() => {
    const text = this.i18n.format(this.value(), this.format());
    return this.unit() ? `${text} ${this.unit()}` : text;
  });

  protected readonly fill = computed(() => {
    const span = this.max() - this.min();
    const pct = span > 0 ? ((this.value() - this.min()) / span) * 100 : 0;
    return `${Math.max(0, Math.min(100, pct))}%`;
  });

  private onChange: (value: number) => void = () => {};
  protected onTouched: () => void = () => {};

  writeValue(value: unknown): void {
    this.value.set(Number(value) || 0);
  }

  registerOnChange(fn: (value: number) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected onInput(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.value.set(value);
    this.onChange(value);
  }
}
