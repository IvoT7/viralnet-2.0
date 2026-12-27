import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { encode } from 'uqr';

/**
 * A QR code as one SVG path, so it stays sharp on a projector.
 * Always dark on white with a quiet border, also in the dark theme: many phone cameras can't read
 * an inverted code.
 *
 * <vn-qr [value]="link" [label]="'aud.qrLabel' | t" />
 */
@Component({
  selector: 'vn-qr',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="'0 0 ' + code().size + ' ' + code().size" role="img" [attr.aria-label]="label()" shape-rendering="crispEdges">
      <path [attr.d]="code().path" fill="#05070b" />
    </svg>
  `,
  styles: `
    :host { display: block; background: #fff; border-radius: 12px; overflow: hidden; }
    svg { display: block; width: 100%; height: auto; }
  `,
})
export class QrCode {
  readonly value = input.required<string>();
  readonly label = input.required<string>();

  protected readonly code = computed(() => {
    const { size, data } = encode(this.value(), { ecc: 'M', border: 3 });
    const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join('');
    return { size, path };
  });
}
