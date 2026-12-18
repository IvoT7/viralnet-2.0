import { TestBed } from '@angular/core/testing';
import { SavedScenarios } from './saved-scenarios';

describe('SavedScenarios panel', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function create() {
    const fixture = TestBed.createComponent(SavedScenarios);
    fixture.componentRef.setInput('items', [
      { id: '1', name: 'Early masks', shareCode: 'abc12345', createdAt: '2026-12-18T09:00:00.000Z' },
    ]);
    fixture.componentRef.setInput('defaultName', 'COVID-19, 1,8 мил.');
    fixture.detectChanges();
    return fixture;
  }

  it('saves with the typed name, or the suggested one when the field is empty', () => {
    const fixture = create();
    const names: string[] = [];
    fixture.componentInstance.save.subscribe((n) => names.push(n));
    const el: HTMLElement = fixture.nativeElement;
    const form = el.querySelector('form')!;

    form.dispatchEvent(new Event('submit'));
    const input = el.querySelector('input')!;
    input.value = '  Lockdown in March  ';
    input.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit'));

    expect(names).toEqual(['COVID-19, 1,8 мил.', 'Lockdown in March']);
  });

  it('lists saved scenarios and emits open and remove', () => {
    const fixture = create();
    const opened: string[] = [];
    const removed: string[] = [];
    fixture.componentInstance.open.subscribe((r) => opened.push(r.id));
    fixture.componentInstance.remove.subscribe((r) => removed.push(r.id));
    const el: HTMLElement = fixture.nativeElement;

    expect(el.textContent).toContain('Early masks');
    (el.querySelector('.open') as HTMLButtonElement).click();
    (el.querySelector('.icon-btn') as HTMLButtonElement).click();
    expect(opened).toEqual(['1']);
    expect(removed).toEqual(['1']);
  });
});
