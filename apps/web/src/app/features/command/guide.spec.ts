import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { button } from '../../../testing/stubs';
import { I18n } from '../../core/i18n/i18n';
import { Guide, GUIDE_STEPS, guideSeen, type GuideTarget, rememberGuide } from './guide';

@Component({ imports: [Guide], template: `<vn-guide [(target)]="target" (closed)="closed = closed + 1" />` })
class Page {
  readonly target = signal<GuideTarget | null>('goal');
  closed = 0;
}

describe('The guide of the first game', () => {
  function open() {
    TestBed.inject(I18n).set('en');
    const fixture = TestBed.createComponent(Page);
    TestBed.tick();
    const press = (key: string) => {
      button(fixture.nativeElement, TestBed.inject(I18n).t(key)).click();
      TestBed.tick();
    };
    return { page: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, press };
  }

  it('goes through all the cards and back, and closes at the end', () => {
    const { page, el, press } = open();
    expect(document.activeElement?.getAttribute('role') ?? el.querySelector('[role=dialog]')).toBeTruthy();
    const seen: unknown[] = [page.target()];
    for (let i = 1; i < GUIDE_STEPS.length; i++) {
      press('guide.next');
      seen.push(page.target());
    }
    expect(seen).toEqual([...GUIDE_STEPS]);
    press('guide.back');
    expect(page.target()).toBe('map');
    press('guide.next');
    expect(page.closed).toBe(0);
    press('guide.play');
    expect(page.closed).toBe(1);
  });

  it('can be skipped, also with Escape', () => {
    const { page, press } = open();
    press('guide.skip');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(page.closed).toBe(2);
  });

  it('is remembered, and a browser that blocks storage is no problem', () => {
    localStorage.clear();
    expect(guideSeen()).toBe(false);
    rememberGuide();
    expect(guideSeen()).toBe(true);
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(guideSeen()).toBe(false);
    blocked.mockRestore();
  });
});
