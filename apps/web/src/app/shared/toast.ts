import { ChangeDetectionStrategy, Component, inject, Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'danger';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private nextId = 1;

  show(text: string, tone: Toast['tone'] = 'info', ms = 2800): void {
    const toast = { id: this.nextId++, text, tone };
    this.toasts.update((list) => [...list.slice(-2), toast]);
    setTimeout(() => this.dismiss(toast.id), ms);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}

@Component({
  selector: 'vn-toasts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toasts" role="status" aria-live="polite">
      @for (toast of service.toasts(); track toast.id) {
        <button type="button" class="toast" [class]="'toast toast-' + toast.tone" (click)="service.dismiss(toast.id)">
          {{ toast.text }}
        </button>
      }
    </div>
  `,
  styles: `
    .toasts {
      position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%);
      display: flex; flex-direction: column; gap: 8px; z-index: 100; align-items: center;
    }
    .toast {
      background: var(--panel-raised); border: 1px solid var(--border-strong); color: var(--text);
      padding: 10px 18px; border-radius: 999px; font: inherit; font-size: 14px; cursor: pointer;
      box-shadow: 0 10px 40px var(--shadow); animation: toast-in 0.25s ease-out;
    }
    .toast-success { border-color: rgba(47, 208, 127, 0.6); }
    .toast-danger { border-color: rgba(255, 61, 90, 0.6); }
    @keyframes toast-in { from { opacity: 0; transform: translateY(8px); } }
  `,
})
export class Toasts {
  protected readonly service = inject(ToastService);
}
