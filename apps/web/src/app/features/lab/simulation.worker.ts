/// <reference lib="webworker" />
import { runEnsemble, type ScenarioConfig } from '@viralnet/engine';

export interface SimulationRequest {
  id: number;
  config: ScenarioConfig;
  runs: number;
}

/**
 * Runs the ensemble off the main thread, so sliders stay smooth while
 * 50+ simulations are computed.
 */
addEventListener('message', ({ data }: MessageEvent<SimulationRequest>) => {
  try {
    const started = performance.now();
    const result = runEnsemble(data.config, { runs: data.runs });
    postMessage({ id: data.id, result, ms: performance.now() - started });
  } catch (error) {
    postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) });
  }
});
