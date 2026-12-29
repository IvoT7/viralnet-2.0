import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/api/api-url';
import { I18n } from '../../core/i18n/i18n';
import { Chart, type ChartOptions } from '../../shared/chart';
import { SimulationService } from '../lab/simulation.service';
import type { CovidEstimate, CovidSeries } from './covid-model';
import { RealData } from './data';

/** ECharts needs a real canvas, which the test DOM does not have. */
@Component({ selector: 'vn-chart', template: '' })
class ChartStub {
  readonly options = input.required<ChartOptions>();
  readonly label = input('');
}

const series: CovidSeries = {
  country: 'MKD',
  name: { mk: 'Македонија', en: 'Macedonia' },
  population: 1_836_713,
  source: { name: 'Our World in Data (WHO)', url: 'https://example.org', license: 'CC BY 4.0' },
  from: '2020-09-27',
  to: '2020-11-15',
  totalCases: 23_574,
  totalDeaths: 591,
  weeks: [
    { week: '2020-09-27', cases: 888, deaths: 29 },
    { week: '2020-10-04', cases: 1204, deaths: 33 },
    { week: '2020-10-11', cases: 2243, deaths: 34 },
    { week: '2020-10-18', cases: 2676, deaths: 55 },
    { week: '2020-10-25', cases: 3405, deaths: 100 },
    { week: '2020-11-01', cases: 5801, deaths: 115 },
    { week: '2020-11-08', cases: 7287, deaths: 191 },
    { week: '2020-11-15', cases: 7362, deaths: 242 },
  ],
};

const estimate: CovidEstimate = {
  country: 'MKD',
  from: '2020-09-27',
  to: '2020-11-08',
  incubationDays: 5,
  infectiousDays: 7,
  points: 7,
  growthPerDay: 0.0504,
  doublingDays: 13.76,
  r2: 0.98,
  beta: 0.2375,
  r0: 1.6625,
  rt: 1.6625,
  immuneShare: 0,
};

function setup(apiUrl = 'http://api.test/api') {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: API_URL, useValue: apiUrl }],
  });
  TestBed.overrideComponent(RealData, { remove: { imports: [Chart] }, add: { imports: [ChartStub] } });
  TestBed.inject(I18n).set('en');
  const fixture = TestBed.createComponent(RealData);
  return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
}

/** Lets signals, resources and the template catch up (not whenStable: open requests count as pending work). */
async function settle(fixture: ReturnType<typeof setup>['fixture']) {
  for (let i = 0; i < 3; i++) {
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
  }
  fixture.detectChanges();
}

describe('Real data page (/data)', () => {
  it('loads the weekly numbers and the estimate for the default wave', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    expect(el.textContent).toContain('Loading the data');

    http.expectOne('http://api.test/api/covid/MKD').flush(series);
    await settle(fixture);
    expect(el.textContent).toContain('23,574');

    const req = http.expectOne((r) => r.url === 'http://api.test/api/covid/MKD/estimate');
    expect(req.request.params.get('from')).toBe('2020-09-27');
    expect(req.request.params.get('to')).toBe('2020-11-08');
    req.flush(estimate);
    await settle(fixture);
    expect(el.textContent).toContain('1.66');
    expect(el.textContent).toContain('13.8');
    expect(el.querySelector('a.btn-primary')?.getAttribute('href')).toMatch(/^\/lab\?s=/);
    expect(el.textContent).toContain('Deaths: model against reality');
    http.verify();
  });

  it('turns the growth into a higher R0 when people were already immune', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    // An earlier wave of 91,835 reported cases: ÷ 25% reported ÷ 1,836,713 people ≈ 20% already immune.
    http.expectOne('http://api.test/api/covid/MKD').flush({
      ...series,
      from: '2020-03-01',
      weeks: [{ week: '2020-03-01', cases: 91_835, deaths: 900 }, ...series.weeks],
    });
    await settle(fixture);
    http.expectOne((r) => r.url.endsWith('/estimate')).flush(estimate);
    await settle(fixture);
    // R0 = Rt / (1 − 20%) = 1.6625 / 0.8 ≈ 2.08
    expect(el.textContent).toContain('2.08');
    expect(el.textContent).toContain('Rₜ 1.66 at the start, 20% already immune');
    expect(el.textContent).toContain('Before this wave 91,835 cases were reported');
  });

  it('simulates once, with the estimated R0, and never with the default one first', async () => {
    const { fixture, http } = setup();
    const run = vi.spyOn(fixture.debugElement.injector.get(SimulationService), 'run').mockImplementation(() => {});
    await settle(fixture);
    http.expectOne('http://api.test/api/covid/MKD').flush(series);
    await settle(fixture);
    http.expectOne((r) => r.url.endsWith('/estimate')).flush(estimate);
    await settle(fixture);
    await vi.waitFor(() => expect(run).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 400));
    // The page's own default (COVID-19, R0 2.8) must not be simulated: it showed wrong numbers for a moment.
    expect(run.mock.calls.map(([config]) => config.disease.r0)).toEqual([1.66]);
  });

  it('takes your own dates, but not half-typed ones', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne('http://api.test/api/covid/MKD').flush(series);
    await settle(fixture);
    http.expectOne((r) => r.url.endsWith('/estimate')).flush(estimate);
    await settle(fixture);

    const [from, to] = el.querySelectorAll<HTMLInputElement>('input[type="date"]');
    from.value = '';
    from.dispatchEvent(new Event('change'));
    await settle(fixture);
    http.verify();

    from.value = '2020-10-04';
    from.dispatchEvent(new Event('change'));
    to.value = '2020-11-15';
    to.dispatchEvent(new Event('change'));
    await settle(fixture);
    const { params } = http.expectOne((r) => r.url.endsWith('/estimate')).request;
    expect([params.get('from'), params.get('to')]).toEqual(['2020-10-04', '2020-11-15']);
    expect(el.querySelector('.waves [aria-pressed="true"]')).toBeNull();
  });

  it('writes the dates in the language of the page', async () => {
    const { fixture } = setup();
    const text = () => (fixture.componentInstance as any).chartText();
    const dates = () => [text().date('2020-11-08'), text().month('2020-11-08'), text().day('2020-11-08')];
    expect(dates()).toEqual(['8 Nov 2020', 'Nov 2020', '8 Nov']);
    TestBed.inject(I18n).set('mk');
    expect(dates()).toEqual(['08.11.2020', '11.2020', '08.11']);
  });

  it('asks again for another wave and explains a window that is too short', async () => {
    const { fixture, http, el } = setup();
    await settle(fixture);
    http.expectOne('http://api.test/api/covid/MKD').flush(series);
    await settle(fixture);
    http.expectOne((r) => r.url.endsWith('/estimate')).flush(estimate);
    await settle(fixture);

    const spring = [...el.querySelectorAll<HTMLButtonElement>('.waves button')].find((b) => b.textContent?.includes('Spring 2020'))!;
    spring.click();
    await settle(fixture);
    const req = http.expectOne((r) => r.url.endsWith('/estimate'));
    expect(req.request.params.get('from')).toBe('2020-03-15');
    req.flush({ message: 'too short' }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    expect(el.textContent).toContain('at least 3 weeks');
  });

  it('explains that the page needs the server when there is no API', async () => {
    const { fixture, http, el } = setup('');
    await settle(fixture);
    expect(el.textContent).toContain('comes from the ViralNet server');
    http.verify();
  });
});
