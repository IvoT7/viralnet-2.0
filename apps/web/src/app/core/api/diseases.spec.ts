import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PATHOGENS } from '@viralnet/engine';
import { API_URL } from './api-url';
import { Diseases } from './diseases';

const zombie = { ...PATHOGENS[0], id: 'custom-1', name: { mk: 'Zombie flu', en: 'Zombie flu' }, r0: 9 };

function setup(apiUrl: string) {
  TestBed.configureTestingModule({
    providers: [Diseases, provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: apiUrl }],
  });
  const diseases = TestBed.inject(Diseases);
  TestBed.tick();
  return { diseases, http: TestBed.inject(HttpTestingController) };
}

const answer = () => new Promise((resolve) => setTimeout(resolve));

describe('Diseases', () => {
  it('has the built-in diseases at once and adds the others when the server answers', async () => {
    const { diseases, http } = setup('http://api.test/api');
    expect(diseases.all()).toEqual(PATHOGENS);
    http.expectOne('http://api.test/api/pathogens').flush([...PATHOGENS, zombie]);
    await answer();
    expect(diseases.all()).toHaveLength(PATHOGENS.length + 1);
    expect(diseases.find('custom-1')?.r0).toBe(9);
    expect(diseases.find('custom-2')).toBeUndefined();
  });

  it('keeps the built-in ones when the server fails', async () => {
    const { diseases, http } = setup('http://api.test/api');
    http.expectOne('http://api.test/api/pathogens').flush('', { status: 500, statusText: 'Broken' });
    await answer();
    expect(diseases.all()).toEqual(PATHOGENS);
  });

  it('asks nothing without a server', () => {
    const { diseases, http } = setup('');
    http.verify();
    expect(diseases.all()).toEqual(PATHOGENS);
  });
});
