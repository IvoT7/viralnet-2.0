import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Auth } from '../../core/auth/auth';
import { ScenarioApi } from './scenario-api';

/** What the Lab lists about a scenario saved to the server. */
export interface SavedRef {
  id: string;
  name: string;
  shareCode: string;
  createdAt: string;
}

const KEY = 'viralnet.myScenarios';
const MAX = 30;

/**
 * "My scenarios", newest first.
 * Logged in → the user's scenarios from the server (GET /api/scenarios/mine).
 * Guest → the scenarios saved from this browser, kept in localStorage.
 */
@Injectable({ providedIn: 'root' })
export class MyScenarios {
  private readonly auth = inject(Auth);
  private readonly api = inject(ScenarioApi);

  private readonly local = signal<SavedRef[]>(read());
  private readonly remote = signal<SavedRef[]>([]);

  readonly items = computed(() => (this.auth.isLoggedIn() ? this.remote() : this.local()));

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.local()));
      } catch {
        // Private mode or storage full: the list just isn't remembered.
      }
    });
    // Load the server list whenever someone logs in; clear it on logout.
    effect(() => {
      if (this.auth.isLoggedIn()) untracked(() => this.refresh());
      else this.remote.set([]);
    });
  }

  refresh(): void {
    this.api.mine().subscribe({
      next: (list) =>
        this.remote.set(list.map(({ id, name, shareCode, createdAt }) => ({ id, name, shareCode, createdAt }))),
      error: () => this.remote.set([]),
    });
  }

  add(ref: SavedRef): void {
    const target = this.auth.isLoggedIn() ? this.remote : this.local;
    target.update((items) => [ref, ...items.filter((i) => i.id !== ref.id)].slice(0, MAX));
  }

  remove(id: string): void {
    this.local.update((items) => items.filter((i) => i.id !== id));
    this.remote.update((items) => items.filter((i) => i.id !== id));
  }
}

function read(): SavedRef[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isRef) : [];
  } catch {
    return [];
  }
}

function isRef(x: unknown): x is SavedRef {
  const r = x as SavedRef;
  return !!r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.shareCode === 'string';
}
