import { TestBed } from '@angular/core/testing';
import { encode } from 'uqr';
import { QrCode } from './qr-code';

describe('QrCode', () => {
  it('draws one square for every dark cell and has a name', () => {
    const link = 'https://viralnet-mk.netlify.app/audience/ABCDE';
    const fixture = TestBed.createComponent(QrCode);
    fixture.componentRef.setInput('value', link);
    fixture.componentRef.setInput('label', 'QR code to join game ABCDE');
    fixture.detectChanges();

    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg')!;
    const dark = encode(link, { ecc: 'M', border: 3 }).data.flat().filter(Boolean).length;
    expect(svg.querySelector('path')!.getAttribute('d')!.match(/M/g)).toHaveLength(dark);
    expect(svg.getAttribute('aria-label')).toBe('QR code to join game ABCDE');
  });
});
