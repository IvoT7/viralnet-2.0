import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The ViralNet mark: a virus whose spikes are network nodes. */
@Component({
  selector: 'vn-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 48 48" aria-hidden="true">
      <g stroke="url(#vn-logo-g)" stroke-width="2.4" stroke-linecap="round">
        <line x1="24" y1="11" x2="24" y2="5" />
        <line x1="24" y1="37" x2="24" y2="43" />
        <line x1="11" y1="24" x2="5" y2="24" />
        <line x1="37" y1="24" x2="43" y2="24" />
        <line x1="14.8" y1="14.8" x2="10.6" y2="10.6" />
        <line x1="33.2" y1="33.2" x2="37.4" y2="37.4" />
        <line x1="33.2" y1="14.8" x2="37.4" y2="10.6" />
        <line x1="14.8" y1="33.2" x2="10.6" y2="37.4" />
      </g>
      <g fill="url(#vn-logo-g)">
        <circle cx="24" cy="4.5" r="2.6" />
        <circle cx="24" cy="43.5" r="2.6" />
        <circle cx="4.5" cy="24" r="2.6" />
        <circle cx="43.5" cy="24" r="2.6" />
        <circle cx="10.2" cy="10.2" r="2.2" />
        <circle cx="37.8" cy="37.8" r="2.2" />
        <circle cx="37.8" cy="10.2" r="2.2" />
        <circle cx="10.2" cy="37.8" r="2.2" />
      </g>
      <circle cx="24" cy="24" r="12" fill="none" stroke="url(#vn-logo-g)" stroke-width="3" />
      <circle cx="24" cy="24" r="4.5" fill="#ff3d5a" />
      <defs>
        <linearGradient id="vn-logo-g" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#ff7a45" />
          <stop offset="1" stop-color="#ff3d5a" />
        </linearGradient>
      </defs>
    </svg>
  `,
  styles: `:host { display: inline-flex; }`,
})
export class Logo {
  readonly size = input(32);
}
