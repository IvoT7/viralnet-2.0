import { TestBed } from '@angular/core/testing';
import { runEnsemble, type ScenarioConfig } from '@viralnet/engine';
import { SimulationService } from './simulation.service';

const config: ScenarioConfig = {
  population: 5000,
  initialInfected: 5,
  days: 40,
  seed: 3,
  interventions: [],
  disease: { r0: 2, incubationDays: 3, infectiousDays: 5, ifr: 0.01 },
};

describe('SimulationService (NFR-01)', () => {
  afterEach(() => vi.unstubAllGlobals());

  describe('with a Web Worker', () => {
    class FakeWorker {
      static last: FakeWorker;
      readonly sent: { id: number }[] = [];
      onmessage!: (event: { data: unknown }) => void;
      terminate = vi.fn();
      constructor() {
        FakeWorker.last = this;
      }
      postMessage(message: { id: number }) {
        this.sent.push(message);
      }
    }
    let sim: SimulationService;
    beforeEach(() => {
      vi.stubGlobal('Worker', FakeWorker);
      TestBed.configureTestingModule({ providers: [SimulationService] });
      sim = TestBed.inject(SimulationService);
    });

    it('ignores an old answer, so a fast slider never shows the wrong result', () => {
      const worker = FakeWorker.last;
      sim.run(config, 5);
      sim.run({ ...config, seed: 4 }, 5);
      const [old, latest] = worker.sent;
      const result = runEnsemble({ ...config, seed: 4 }, { runs: 5 });
      worker.onmessage({ data: { id: old.id, result: runEnsemble(config, { runs: 5 }), ms: 1 } });
      expect(sim.result()).toBeNull();
      expect(sim.running()).toBe(true);
      worker.onmessage({ data: { id: latest.id, result, ms: 12 } });
      expect(sim.result()).toBe(result);
      expect(sim.running()).toBe(false);
      expect(sim.ms()).toBe(12);
    });

    it('shows the error of a run that failed, and stops with the page', () => {
      const worker = FakeWorker.last;
      sim.run(config, 5);
      worker.onmessage({ data: { id: worker.sent[0].id, error: 'too many' } });
      expect(sim.error()).toBe('too many');
      expect(sim.running()).toBe(false);
      TestBed.resetTestingModule();
      expect(worker.terminate).toHaveBeenCalled();
    });
  });

  it('gives the same result without workers', async () => {
    vi.stubGlobal('Worker', undefined);
    TestBed.configureTestingModule({ providers: [SimulationService] });
    const sim = TestBed.inject(SimulationService);
    sim.run(config, 5);
    await vi.waitFor(() => expect(sim.running()).toBe(false));
    expect(sim.result()).toEqual(runEnsemble(config, { runs: 5 }));
    sim.run({ ...config, population: 1 }, 5);
    await vi.waitFor(() => expect(sim.error()).toBeTruthy());
  });
});
