import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../../core/api/api-url';
import { MyScenarios, type SavedRef } from './my-scenarios';

const ref = (id: string, name = `Scenario ${id}`): SavedRef => ({
  id,
  name,
  shareCode: `code-${id}`,
  createdAt: '2026-12-18T09:00:00.000Z',
});

describe('MyScenarios (saved from this browser)', () => {
  beforeEach(() => {
    localStorage.clear();
    // No API URL → nobody is logged in → the browser list is used.
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: '' }],
    });
  });

  it('keeps the newest first, without duplicates, and remembers them in localStorage', () => {
    const store = TestBed.inject(MyScenarios);
    store.add(ref('a'));
    store.add(ref('b'));
    store.add(ref('a', 'Renamed'));
    expect(store.items().map((i) => i.id)).toEqual(['a', 'b']);
    expect(store.items()[0].name).toBe('Renamed');

    TestBed.tick(); // run the effect that writes localStorage
    const saved = JSON.parse(localStorage.getItem('viralnet.myScenarios')!) as SavedRef[];
    expect(saved.map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('removes items and ignores broken localStorage data', () => {
    localStorage.setItem('viralnet.myScenarios', JSON.stringify([ref('x'), { nope: true }, 'junk']));
    const store = TestBed.inject(MyScenarios);
    expect(store.items().map((i) => i.id)).toEqual(['x']);
    store.remove('x');
    expect(store.items()).toEqual([]);
  });
});
