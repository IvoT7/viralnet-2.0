import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { runEnsemble, type EnsembleResult, type ScenarioConfig } from '@viralnet/engine';

interface WorkerReply {
  id: number;
  result?: EnsembleResult;
  ms?: number;
  error?: string;
}

/**
 * Sends scenarios to the Web Worker and exposes the latest result as signals.
 * Older replies are ignored, so fast slider changes never show stale results.
 */
@Injectable()
export class SimulationService {
  readonly result = signal<EnsembleResult | null>(null);
  readonly running = signal(false);
  readonly ms = signal(0);
  readonly error = signal<string | null>(null);

  private readonly worker?: Worker;
  private lastId = 0;

  constructor() {
    if (typeof Worker !== 'undefined') {
      this.worker = new Worker(new URL('./simulation.worker', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => this.accept(data);
    }
    inject(DestroyRef).onDestroy(() => this.worker?.terminate());
  }

  run(config: ScenarioConfig, runs: number): void {
    const id = ++this.lastId;
    this.running.set(true);
    if (this.worker) {
      this.worker.postMessage({ id, config, runs });
      return;
    }
    // Fallback for environments without workers.
    setTimeout(() => {
      try {
        const started = performance.now();
        this.accept({ id, result: runEnsemble(config, { runs }), ms: performance.now() - started });
      } catch (error) {
        this.accept({ id, error: String(error) });
      }
    });
  }

  private accept(reply: WorkerReply): void {
    if (reply.id !== this.lastId) return;
    this.running.set(false);
    if (reply.error || !reply.result) {
      this.error.set(reply.error ?? 'Unknown error');
      return;
    }
    this.error.set(null);
    this.ms.set(reply.ms ?? 0);
    this.result.set(reply.result);
  }
}
