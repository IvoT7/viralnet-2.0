import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { I18n } from './i18n';
import { I18nTitleStrategy } from './title-strategy';

@Component({ template: '' })
class Page {}

describe('I18nTitleStrategy', () => {
  it('translates the title of the page and follows the language', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'lab', title: 'title.lab', component: Page },
          { path: 'plain', component: Page },
        ]),
        { provide: TitleStrategy, useExisting: I18nTitleStrategy },
      ],
    });
    const i18n = TestBed.inject(I18n);
    const harness = await RouterTestingHarness.create();
    const titles: string[] = [];
    for (const lang of ['en', 'mk'] as const) {
      i18n.set(lang);
      await harness.navigateByUrl('/lab');
      TestBed.tick();
      expect(document.title).toBe(`${i18n.t('title.lab')} · ViralNet`);
      titles.push(document.title);
    }
    expect(titles[0]).not.toBe(titles[1]);
    await harness.navigateByUrl('/plain');
    TestBed.tick();
    expect(document.title).toBe('ViralNet');
  });
});
