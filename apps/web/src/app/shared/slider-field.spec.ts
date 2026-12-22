import { TestBed } from '@angular/core/testing';
import { I18n } from '../core/i18n/i18n';
import { SliderField } from './slider-field';

describe('vn-slider', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function create(unit = '') {
    const fixture = TestBed.createComponent(SliderField);
    fixture.componentRef.setInput('label', 'R₀');
    fixture.componentRef.setInput('min', 0.5);
    fixture.componentRef.setInput('max', 20);
    fixture.componentRef.setInput('step', 0.1);
    fixture.componentRef.setInput('format', 'dec1');
    fixture.componentRef.setInput('unit', unit);
    fixture.componentInstance.writeValue(2.8);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    return { fixture, el, input: el.querySelector('input')! };
  }

  it('has a label and reads out the value the way it is shown (screen readers)', () => {
    const { fixture, el, input } = create('days');
    const label = el.querySelector('label')!;
    expect(label.getAttribute('for')).toBe(input.id);
    expect(label.textContent).toBe('R₀');
    // Macedonian by default: decimal comma.
    expect(input.getAttribute('aria-valuetext')).toBe('2,8 days');

    TestBed.inject(I18n).set('en');
    fixture.detectChanges();
    expect(input.getAttribute('aria-valuetext')).toBe('2.8 days');
    expect(el.querySelector('.value')!.textContent).toBe('2.8 days');
  });

  it('sends the new number to the form when it moves', () => {
    const { input, fixture } = create();
    const values: number[] = [];
    fixture.componentInstance.registerOnChange((v) => values.push(v));

    input.value = '3.4';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(values).toEqual([3.4]);
    expect(input.getAttribute('aria-valuetext')).toBe('3,4');
  });
});
