import { effect, Injectable, signal } from '@angular/core';

/** What the browser remembers about a scenario it saved to the server. */
export interface SavedRef {
  id: string;
  name: string;
  shareCode: string;
  createdAt: string;
}

const KEY = 'viralnet.myScenarios';
const MAX = 30;

/**
 * "My scenarios": the scenarios saved from this browser, newest first, kept in localStorage.
 * After login exists, the list can come from the server per user instead.
 */
@Injectable({ providedIn: 'root' })
export class MyScenarios {
  private readonly list = signal<SavedRef[]>(read());
  readonly items = this.list.asReadonly();

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.list()));
      } catch {
        // Private mode or storage full: the list just isn't remembered.
      }
    });
  }

  add(ref: SavedRef): void {
    this.list.update((items) => [ref, ...items.filter((i) => i.id !== ref.id)].slice(0, MAX));
  }

  remove(id: string): void {
    this.list.update((items) => items.filter((i) => i.id !== id));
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
