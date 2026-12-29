import { downloadPdfReport, type ReportInput } from './pdf-report';

interface Drawn {
  text: string;
  x: number;
  y: number;
}

/** A page that remembers what was written on it. The browser test downloads a real PDF. */
const page = vi.hoisted(() => ({
  texts: [] as { text: string; x: number; y: number }[],
  images: [] as { x: number; y: number; w: number; h: number }[],
  fonts: [] as string[],
  imageSize: { width: 1600, height: 600 },
  saved: '',
}));

vi.mock('jspdf', () => {
  class jsPDF {
    text(text: string | string[], x: number, y: number) {
      for (const [i, line] of [text].flat().entries()) page.texts.push({ text: line, x, y: y + i * 3.2 });
      return this;
    }
    addImage(_image: string, _type: string, x: number, y: number, w: number, h: number) {
      page.images.push({ x, y, w, h });
    }
    addFileToVFS(name: string, base64: string) {
      page.fonts.push(`${name}:${atob(base64)}`);
    }
    splitTextToSize = (text: string) => text.split('\n');
    getImageProperties = () => page.imageSize;
    save(name: string) {
      page.saved = name;
    }
    addFont() {}
    rect() {}
    line = () => this;
    setFont = () => this;
    setFontSize = () => this;
    setTextColor = () => this;
    setFillColor = () => this;
    setDrawColor = () => this;
  }
  return { jsPDF };
});

const range = { low: 1, median: 2, high: 3 };
const report: ReportInput = {
  title: 'Рано со маски',
  diseaseName: 'COVID-19',
  custom: false,
  r0: 2.8,
  incubationDays: 5,
  infectiousDays: 7,
  ifrPct: 0.6,
  population: 1_840_000,
  initialInfected: 20,
  immunePct: 10,
  days: 365,
  runs: 50,
  seed: 42,
  interventions: [
    { type: 'masks', startDay: 10, endDay: 220 },
    { type: 'lockdown', startDay: 30, endDay: 60 },
  ],
  summary: { peakInfected: range, peakDay: range, totalInfected: range, attackRate: range, deaths: range } as ReportInput['summary'],
  herdImmunity: 0.643,
  date: new Date(2026, 11, 18),
};
const PAGE = { width: 210, height: 297, margin: 16 };
const download = (change: Partial<ReportInput> = {}) =>
  downloadPdfReport({ ...report, ...change }, (key) => key, (value) => String(value), 'viralnet.pdf');
const written = () => page.texts.map((x: Drawn) => x.text);

describe('PDF report on paper (FR-07)', () => {
  beforeEach(() => {
    Object.assign(page, { texts: [], images: [], fonts: [], imageSize: { width: 1600, height: 600 }, saved: '' });
    vi.stubGlobal('fetch', async (url: string) => new Response(url));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('writes the title, the parameters, both measures and every result, and saves the file', async () => {
    await download({ link: 'https://viralnet.test/lab?id=abc' });
    expect(written()).toEqual(
      expect.arrayContaining(['Рано со маски', 'R₀', '2.8', '1840000', '•  iv.masks: pdf.dayRange', '•  iv.lockdown: pdf.dayRange']),
    );
    expect(written()).toEqual(expect.arrayContaining(['kpi.peak', 'kpi.peakDay', 'kpi.infected', 'kpi.deaths', 'kpi.herd', '0.643']));
    expect(written()).toContain('https://viralnet.test/lab?id=abc');
    expect(page.saved).toBe('viralnet.pdf');
  });

  it('uses the fonts with Cyrillic letters', async () => {
    await download();
    expect(page.fonts).toEqual(['Inter-Regular.ttf:/fonts/Inter-Regular.ttf', 'Inter-Bold.ttf:/fonts/Inter-Bold.ttf']);
  });

  it('never writes two things on the same place, or outside the page', async () => {
    await download({ link: 'https://viralnet.test/lab?id=abc' });
    const places = page.texts.map((x) => `${x.x.toFixed(1)}/${x.y.toFixed(1)}`);
    expect(new Set(places).size).toBe(places.length);
    for (const { x, y } of page.texts) {
      expect(x).toBeGreaterThanOrEqual(PAGE.margin);
      expect(x).toBeLessThan(PAGE.width - PAGE.margin);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(PAGE.height);
    }
  });

  it('keeps both charts on the page and in their shape', async () => {
    await download({ mainChart: 'data:main', rtChart: 'data:rt' });
    expect(page.images).toHaveLength(2);
    for (const { x, y, w, h } of page.images) {
      expect(w / h).toBeCloseTo(1600 / 600);
      expect(x + w).toBeLessThanOrEqual(PAGE.width - PAGE.margin);
      expect(y + h).toBeLessThanOrEqual(PAGE.height - 18);
    }
    expect(page.images[1].y).toBeGreaterThanOrEqual(page.images[0].y + page.images[0].h);
  });

  it('shrinks a tall chart, and leaves out one that has no room', async () => {
    page.imageSize = { width: 1000, height: 1200 };
    await download({ mainChart: 'data:main', rtChart: 'data:rt' });
    expect(page.images).toHaveLength(1);
    const [{ y, w, h }] = page.images;
    expect(y + h).toBeCloseTo(PAGE.height - 18);
    expect(w / h).toBeCloseTo(1000 / 1200);
  });

  it('works without charts, and fails loudly when a font is missing', async () => {
    await download({ mainChart: undefined, rtChart: 'data:rt' });
    expect(page.images).toHaveLength(1);

    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    page.saved = '';
    await expect(download()).rejects.toThrow('/fonts/Inter-Regular.ttf: 404');
    expect(page.saved).toBe('');
  });
});
