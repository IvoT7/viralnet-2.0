import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/pipes';
import type { SavedRef } from './my-scenarios';

export type ServerCheck = 'running' | 'same' | 'different';

/**
 * Sidebar panel: save the current scenario to the server, and the list of saved ones.
 * Presentational: the Lab does the HTTP calls through the outputs.
 */
@Component({
  selector: 'vn-saved-scenarios',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslatePipe, DatePipe],
  template: `
    <section class="panel panel-pad" aria-labelledby="saved-title">
      <h2 id="saved-title" class="panel-title"><span class="step mono">5</span>{{ 'saved.title' | t }}</h2>

      <form class="save-form" [formGroup]="form" (ngSubmit)="submit()">
        <label class="field">
          <span class="field-row">{{ 'saved.name' | t }}</span>
          <input
            class="input"
            formControlName="name"
            maxlength="80"
            autocomplete="off"
            [class.invalid]="form.controls.name.invalid && form.controls.name.touched"
            [placeholder]="defaultName()"
          />
        </label>
        <button type="submit" class="btn btn-primary btn-sm" [disabled]="busy()">
          {{ (busy() ? 'saved.saving' : 'saved.save') | t }}
        </button>
      </form>
      <p class="faint hint">{{ (loggedIn() ? 'saved.hintUser' : 'saved.hint') | t }}</p>
      @if (check(); as c) {
        <p class="check" [class.check-bad]="c === 'different'" role="status">
          {{ (c === 'running' ? 'saved.checkRunning' : c === 'same' ? 'saved.checkSame' : 'saved.checkDifferent') | t }}
        </p>
      }

      @if (items().length) {
        <h3 class="list-title">{{ 'saved.mine' | t }}</h3>
        <ul class="list">
          @for (item of items(); track item.id) {
            <li class="item">
              <button type="button" class="open" (click)="open.emit(item)" [attr.aria-label]="('saved.open' | t) + ': ' + item.name">
                <span class="item-name">{{ item.name }}</span>
                <span class="item-meta mono">{{ item.createdAt | date: 'dd.MM.yyyy HH:mm' }} · {{ item.shareCode }}</span>
              </button>
              <button type="button" class="icon-btn" (click)="remove.emit(item)" [attr.aria-label]="('saved.delete' | t) + ': ' + item.name">✕</button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .step { width: 20px; height: 20px; border-radius: 6px; display: inline-grid; place-items: center; font-size: 11px; color: var(--accent); background: rgba(56, 225, 255, 0.1); }
    .save-form { display: flex; gap: 8px; align-items: flex-end; }
    .save-form .field { flex: 1; margin-bottom: 0; }
    .save-form .btn { height: 38px; }
    .hint { font-size: 12px; margin: 8px 0 0; }
    .check { font-size: 12px; margin: 8px 0 0; padding: 6px 10px; border-radius: 8px; color: var(--good); background: rgba(47, 208, 127, 0.08); }
    .check-bad { color: var(--warn); background: rgba(255, 176, 32, 0.08); }
    .list-title { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-2); margin: 16px 0 8px; }
    .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .item { display: flex; align-items: center; gap: 6px; border: 1px solid var(--border); border-radius: 10px; padding: 4px 4px 4px 0; }
    .open { flex: 1; min-width: 0; display: grid; gap: 2px; text-align: left; background: none; border: 0; color: inherit; padding: 4px 10px; cursor: pointer; border-radius: 8px; }
    .open:hover, .open:focus-visible { background: rgba(255, 255, 255, 0.04); }
    .item-name { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .item-meta { font-size: 11px; color: var(--text-3); }
    .icon-btn { background: none; border: 0; color: var(--text-3); cursor: pointer; width: 30px; height: 30px; border-radius: 8px; flex: none; }
    .icon-btn:hover, .icon-btn:focus-visible { color: var(--text); background: rgba(255, 255, 255, 0.06); }
  `,
})
export class SavedScenarios {
  readonly items = input.required<readonly SavedRef[]>();
  readonly busy = input(false);
  /** Logged-in users save to their profile; guests to this browser's list. */
  readonly loggedIn = input(false);
  /** Used when the name field is left empty. */
  readonly defaultName = input('');
  /** After a save the server runs the scenario too: did it get the same numbers as the browser? */
  readonly check = input<ServerCheck | null>(null);

  readonly save = output<string>();
  readonly open = output<SavedRef>();
  readonly remove = output<SavedRef>();

  protected readonly i18n = inject(I18n);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.maxLength(80)]],
  });

  constructor() {
    // Clear the name after a save finishes.
    let wasBusy = false;
    effect(() => {
      const busy = this.busy();
      if (wasBusy && !busy) this.form.reset();
      wasBusy = busy;
    });
  }

  protected submit(): void {
    if (this.busy()) return;
    const name = this.form.controls.name.value.trim() || this.defaultName();
    if (!name) return;
    this.save.emit(name.slice(0, 80));
  }
}
