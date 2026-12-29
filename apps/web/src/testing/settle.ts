import { TestBed } from '@angular/core/testing';

/** Lets promises, effects and HTTP answers finish. `whenStable` would wait forever for pages with a running clock. */
export async function settle(rounds = 3): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  }
  TestBed.tick();
}
