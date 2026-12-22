import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from './core/auth/auth';
import { ColorScheme } from './core/color-scheme';
import { I18n } from './core/i18n/i18n';
import { TranslatePipe } from './core/i18n/pipes';
import { Logo } from './shared/logo';
import { Toasts } from './shared/toast';

@Component({
  selector: 'vn-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe, Logo, Toasts],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly i18n = inject(I18n);
  protected readonly auth = inject(Auth);
  protected readonly scheme = inject(ColorScheme);
  private readonly router = inject(Router);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: null },
  );

  /** The Command Center uses the whole screen, so it hides the footer. */
  protected readonly fullscreen = computed(() => this.url()?.startsWith('/command') ?? false);
  /**
   * Pages load lazily, so at first there is only the top bar. The footer waits for the first page;
   * otherwise it is drawn at the top and then jumps down when the page arrives (layout shift).
   */
  protected readonly showFooter = computed(() => this.url() !== null && !this.fullscreen());
  protected readonly year = new Date().getFullYear();

  constructor() {
    // The Command Center map only has a dark look, so it stays dark in the light theme.
    effect(() => this.scheme.forceDark.set(this.fullscreen()));
  }

  /**
   * "Skip to content": move the keyboard focus to the page itself. A plain href="#main" is not enough,
   * because <base href="/"> turns it into "/#main", which would open the home page from any other page.
   */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
