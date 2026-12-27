import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CITIES, createWorld, type Difficulty, type GameEvent, getPathogen, POLICIES, VACCINE_DAY } from '@viralnet/engine';
import { Diseases } from '../../core/api/diseases';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { QrCode } from '../../shared/qr-code';
import { ToastService } from '../../shared/toast';
import { MapView3d } from '../command/map-view';
import { newsText } from '../command/news-text';
import { POLICY_ICONS } from '../command/policy-icons';
import { AudienceService, type Failure } from './audience.service';
import { errorKey } from './error-key';

/**
 * /audience: the big screen of audience mode. The host picks a disease, the room scans the QR code,
 * and the screen shows the map and the votes live. Phones use audience-phone.ts.
 */
@Component({
  selector: 'vn-audience-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedPipe, NumberPipe, MapView3d, QrCode],
  providers: [Diseases, AudienceService],
  templateUrl: './audience-host.html',
  styleUrl: './audience-host.css',
})
export class AudienceHost {
  protected readonly room = inject(AudienceService);
  protected readonly auth = inject(Auth);
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly diseases = inject(Diseases);
  protected readonly cities = [...CITIES].sort((a, b) => b.population - a.population);
  protected readonly difficulties: Difficulty[] = ['easy', 'normal', 'hard'];
  protected readonly icons = POLICY_ICONS;
  protected readonly vaccineDay = VACCINE_DAY;
  protected readonly busy = signal(false);

  protected readonly form = this.fb.group({
    pathogenId: 'covid19',
    originCityId: 'skopje',
    difficulty: this.fb.control<Difficulty>('normal'),
  });
  protected readonly codeForm = this.fb.group({ code: ['', [Validators.required, Validators.pattern(/^\s*[a-z]{5}\s*$/i)]] });

  protected readonly state = this.room.state;
  protected readonly game = computed(() => this.state()?.game ?? null);
  /** What the QR code opens. */
  protected readonly link = computed(() => `${location.origin}/audience/${this.state()?.code ?? ''}`);
  protected readonly coveredCities = computed(() => Object.keys(this.state()?.cityMayors ?? {}).length);

  private readonly previewCities = createWorld({ disease: getPathogen('covid19'), originCityId: 'skopje', initialInfected: 0 }).cities;
  protected readonly mapCities = computed(() => this.game()?.cities.map((c) => ({ ...c, history: [] })) ?? this.previewCities);
  protected readonly travelFactor = computed(() => {
    const active = this.game()?.active;
    return active ? (active.travel ? 0.2 : 1) * (active.lockdown ? 0.3 : 1) : 1;
  });

  /** One row per measure for the vote bars. */
  protected readonly rows = computed(() => {
    const s = this.state();
    const day = s?.game?.day ?? 0;
    return (s?.votes.measures ?? []).map((m) => ({
      ...m,
      on: s?.game?.active[m.policyId] ?? false,
      locked: day < (POLICIES.find((p) => p.id === m.policyId)?.unlockDay ?? 0),
    }));
  });

  protected readonly podium = computed(() =>
    (this.state()?.result?.cities ?? []).slice(0, 3).map((c) => ({ ...c, name: CITIES.find((x) => x.id === c.cityId)!.name })),
  );

  private readonly finished = computed(() => this.state()?.status === 'finished');

  constructor() {
    // The result appears at the top of the page.
    effect(() => {
      if (this.finished()) window.scrollTo(0, 0);
    });
    void this.room.resumeHost();
    // The room is gone (another tab opened a new one, or the server restarted): back to the form.
    effect(() => {
      if (!this.room.closed()) return;
      untracked(() => {
        this.toast.show(this.i18n.t('aud.closed'), 'info');
        void this.room.close();
      });
    });
  }

  protected create(): Promise<void> {
    return this.run(() => this.room.create(this.form.getRawValue()));
  }

  protected start(): Promise<void> {
    return this.run(() => this.room.start());
  }

  protected close(): Promise<void> {
    return this.room.close();
  }

  /** For people who can't scan the code: type it in. */
  protected openCode(): void {
    const code = this.codeForm.getRawValue().code.trim().toUpperCase();
    if (this.codeForm.valid) void this.router.navigate(['/audience', code]);
  }

  protected newsText(e: GameEvent): string {
    return newsText(this.i18n, e);
  }

  private async run(action: () => Promise<{ ok: true } | Failure>): Promise<void> {
    this.busy.set(true);
    const answer = await action();
    this.busy.set(false);
    if (!answer.ok) this.toast.show(this.i18n.t(errorKey(answer.error)), 'danger');
  }
}
