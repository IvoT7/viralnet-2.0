import { parseOwidCsv, toWeeks, weekEnding } from './covid-data.js';

const CSV = [
  'date,location,new_cases,new_deaths,total_cases,total_deaths,weekly_cases',
  '2020-02-23,North Macedonia,0,0,0,0,',
  '2020-03-01,North Macedonia,1,0,1,0,1',
  '2020-03-01,"Bonaire, Sint Eustatius and Saba",7,0,7,0,7',
  '2020-03-02,North Macedonia,,,,,',
  '2020-03-08,North Macedonia,3.0,1,4,1,3',
  '2020-03-04,North Macedonia,2,0,3,0,',
].join('\r\n');

describe('Our World in Data CSV (FR-14)', () => {
  it('keeps the rows of one location, sorted, and carries the total over empty cells', () => {
    const days = parseOwidCsv(CSV, 'North Macedonia', 'MKD');
    expect(days.map((d) => d.date)).toEqual(['2020-02-23', '2020-03-01', '2020-03-02', '2020-03-04', '2020-03-08']);
    expect(days[2]).toEqual({ country: 'MKD', date: '2020-03-02', newCases: 0, totalCases: 1, deaths: 0 });
    expect(days[4]).toEqual({ country: 'MKD', date: '2020-03-08', newCases: 3, totalCases: 4, deaths: 1 });
  });

  it('reads quoted names with commas and refuses files without the needed columns', () => {
    expect(parseOwidCsv(CSV, 'Bonaire, Sint Eustatius and Saba', 'BES')).toHaveLength(1);
    expect(() => parseOwidCsv('date,location\n2020-03-01,X', 'X', 'X')).toThrow(/new_cases/);
    expect(() => parseOwidCsv('date,location,new_cases,new_deaths,total_cases\n03/01/2020,X,1,0,1', 'X', 'X')).toThrow(
      /Bad date/,
    );
  });

  it('adds days up into weeks that end on Sunday and starts at the first case', () => {
    expect(weekEnding('2020-03-02')).toBe('2020-03-08'); // Monday → that week's Sunday
    expect(weekEnding('2020-03-08')).toBe('2020-03-08'); // Sunday stays
    const weeks = toWeeks(parseOwidCsv(CSV, 'North Macedonia', 'MKD'));
    expect(weeks).toEqual([
      { week: '2020-03-01', cases: 1, deaths: 0 },
      { week: '2020-03-08', cases: 5, deaths: 1 },
    ]);
  });
});
