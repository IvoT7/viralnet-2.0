import type { EnsembleResult, Intervention } from '@viralnet/engine';

type Translate = (key: string, params?: Record<string, string | number>) => string;
type Format = (value: number, style?: 'int' | 'compact' | 'pct' | 'dec1' | 'dec2') => string;

export interface ReportInput {
  /** Scenario title (saved name, or the disease name). */
  title: string;
  diseaseName: string;
  custom: boolean;
  r0: number;
  incubationDays: number;
  infectiousDays: number;
  ifrPct: number;
  population: number;
  initialInfected: number;
  /** % already immune on day 0. */
  immunePct: number;
  days: number;
  runs: number;
  seed: number;
  interventions: readonly Pick<Intervention, 'type' | 'startDay' | 'endDay'>[];
  summary: EnsembleResult['summary'];
  herdImmunity: number;
  /** PNG data URLs of the charts (from ECharts), when available. */
  mainChart?: string;
  rtChart?: string;
  /** Link that opens this scenario again, if there is one. */
  link?: string;
  date: Date;
}

export interface ReportContent {
  heading: string;
  subtitle: string;
  parameters: [string, string][];
  measures: string[];
  results: [string, string, string][];
  footnote: string;
}

/**
 * Turns the scenario and its result into translated text rows. Kept free of jsPDF and the DOM,
 * so it can be unit-tested; `downloadPdfReport` only draws these rows.
 */
export function buildReportContent(r: ReportInput, t: Translate, fmt: Format): ReportContent {
  const days = t('common.days');
  const range = (low: number, high: number, style: Parameters<Format>[1] = 'compact') =>
    `${fmt(low, style)} – ${fmt(high, style)}`;
  const s = r.summary;
  return {
    heading: r.title,
    subtitle: t('pdf.subtitle', { date: `${pad(r.date.getDate())}.${pad(r.date.getMonth() + 1)}.${r.date.getFullYear()}` }),
    parameters: [
      [t('lab.disease'), r.custom ? `${r.diseaseName} (${t('lab.custom')})` : r.diseaseName],
      ['R₀', fmt(r.r0, 'dec1')],
      [t('lab.incubation'), `${fmt(r.incubationDays, 'dec1')} ${days}`],
      [t('lab.infectious'), `${fmt(r.infectiousDays, 'dec1')} ${days}`],
      ['IFR', `${fmt(r.ifrPct, 'dec1')}%`],
      [t('lab.population'), fmt(r.population)],
      [t('pdf.initialInfected'), fmt(r.initialInfected)],
      ...(r.immunePct > 0 ? [[t('lab.immune'), `${fmt(r.immunePct, 'dec1')}%`] as [string, string]] : []),
      [t('lab.days'), `${fmt(r.days)} ${days}`],
      [t('lab.runs'), fmt(r.runs)],
      [t('lab.seed'), String(r.seed)],
    ],
    measures: r.interventions.length
      ? r.interventions.map((iv) => `${t('iv.' + iv.type)}: ${t('pdf.dayRange', { from: iv.startDay, to: iv.endDay })}`)
      : [t('pdf.noMeasures')],
    results: [
      [t('kpi.peak'), fmt(s.peakInfected.median), range(s.peakInfected.low, s.peakInfected.high)],
      [t('kpi.peakDay'), fmt(s.peakDay.median), range(s.peakDay.low, s.peakDay.high, 'int')],
      [t('kpi.infected'), fmt(s.attackRate.median, 'pct'), range(s.attackRate.low, s.attackRate.high, 'pct')],
      [t('kpi.deaths'), fmt(s.deaths.median), range(s.deaths.low, s.deaths.high)],
      [t('kpi.herd'), fmt(r.herdImmunity, 'pct'), ''],
    ],
    footnote: t('pdf.footnote', { runs: r.runs }),
  };
}

/** Builds the A4 PDF and downloads it. jsPDF and the font are loaded only when this runs. */
export async function downloadPdfReport(r: ReportInput, t: Translate, fmt: Format, fileName: string): Promise<void> {
  const [{ jsPDF }, regular, bold] = await Promise.all([
    import('jspdf'),
    loadFont('/fonts/Inter-Regular.ttf'),
    loadFont('/fonts/Inter-Bold.ttf'),
  ]);
  const c = buildReportContent(r, t, fmt);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  // Inter has Cyrillic letters; jsPDF's built-in fonts do not.
  doc.addFileToVFS('Inter-Regular.ttf', regular);
  doc.addFont('Inter-Regular.ttf', 'Inter', 'normal');
  doc.addFileToVFS('Inter-Bold.ttf', bold);
  doc.addFont('Inter-Bold.ttf', 'Inter', 'bold');

  const W = 210;
  const M = 16;
  let y = 0;

  // Header band
  doc.setFillColor(10, 15, 23);
  doc.rect(0, 0, W, 30, 'F');
  doc.setTextColor(56, 225, 255);
  doc.setFont('Inter', 'bold').setFontSize(9);
  doc.text('VIRALNET 2.0 · ' + t('pdf.kind').toUpperCase(), M, 11);
  doc.setTextColor(255, 255, 255).setFontSize(17);
  doc.text(doc.splitTextToSize(c.heading, W - 2 * M)[0] as string, M, 20);
  doc.setFont('Inter', 'normal').setFontSize(9).setTextColor(170, 180, 195);
  doc.text(c.subtitle, M, 26);
  y = 40;

  const section = (title: string) => {
    doc.setFont('Inter', 'bold').setFontSize(10).setTextColor(20, 30, 45);
    doc.text(title.toUpperCase(), M, y);
    doc.setDrawColor(220, 226, 234).line(M, y + 1.6, W - M, y + 1.6);
    y += 7;
  };

  // Parameters (two columns) and measures
  section(t('pdf.parameters'));
  doc.setFontSize(9.5);
  const half = Math.ceil(c.parameters.length / 2);
  c.parameters.forEach(([label, value], i) => {
    const col = i < half ? 0 : 1;
    const row = i < half ? i : i - half;
    const x = M + col * ((W - 2 * M) / 2);
    const yy = y + row * 5.6;
    doc.setFont('Inter', 'normal').setTextColor(95, 108, 126).text(label, x, yy);
    doc.setFont('Inter', 'bold').setTextColor(20, 30, 45).text(value, x + 46, yy);
  });
  y += half * 5.6 + 3;

  section(t('lab.measures'));
  doc.setFont('Inter', 'normal').setFontSize(9.5).setTextColor(20, 30, 45);
  for (const line of c.measures) {
    doc.text('•  ' + line, M, y);
    y += 5.4;
  }
  y += 3;

  // Results table
  section(t('pdf.results'));
  doc.setFontSize(8.5).setTextColor(95, 108, 126);
  doc.text(t('pdf.median'), M + 80, y);
  doc.text(t('pdf.range'), M + 120, y);
  y += 5.4;
  doc.setFontSize(9.5);
  for (const [label, median, rng] of c.results) {
    doc.setFont('Inter', 'normal').setTextColor(20, 30, 45).text(label, M, y);
    doc.setFont('Inter', 'bold').text(median, M + 80, y);
    doc.setFont('Inter', 'normal').setTextColor(95, 108, 126).text(rng, M + 120, y);
    y += 5.6;
  }
  y += 4;

  // Charts (images as on screen, in the dark or the light theme)
  // Keep each chart's own aspect ratio; shrink it if the page is running out.
  const chartW = W - 2 * M;
  const bottom = 297 - 18;
  for (const image of [r.mainChart, r.rtChart]) {
    if (!image) continue;
    const { width, height } = doc.getImageProperties(image);
    let w = chartW;
    let h = (chartW * height) / width;
    if (y + h > bottom) {
      h = bottom - y;
      w = (h * width) / height;
    }
    if (h < 25) break;
    doc.addImage(image, 'PNG', M, y, w, h, undefined, 'FAST');
    y += h + 4;
  }

  // Footer
  doc.setFont('Inter', 'normal').setFontSize(7.5).setTextColor(120, 130, 145);
  const foot = doc.splitTextToSize(c.footnote + (r.link ? `\n${r.link}` : ''), W - 2 * M) as string[];
  doc.text(foot, M, 297 - 8 - (foot.length - 1) * 3.2);

  doc.save(fileName);
}

async function loadFont(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Font ${url}: ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}
