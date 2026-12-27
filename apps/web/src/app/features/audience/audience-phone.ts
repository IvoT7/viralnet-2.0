import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CITIES, POLICIES, type PolicyId } from '@viralnet/engine';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { ToastService } from '../../shared/toast';
import { POLICY_ICONS } from '../command/policy-icons';
import { AudienceService, type JoinAnswer } from './audience.service';
import { errorKey } from './error-key';

/**
 * /audience/:code: what a phone opens from the QR code. Pick a city, then vote. No account needed.
 * The page doesn't load the map, so it opens fast on mobile data.
 */
@Component({
  selector: 'vn-audience-phone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, LocalizedPipe, NumberPipe],
  providers: [AudienceService],
  templateUrl: './audience-phone.html',
  styleUrl: './audience-phone.css',
})
export class AudiencePhone {
  protected readonly room = inject(AudienceService);
  protected readonly i18n = inject(I18n);
  private readonly toast = inject(ToastService);

  /** From the address (component input binding). */
  readonly code = input.required<string>();
  private readonly roomCode = computed(() => this.code().trim().toUpperCase());

  protected readonly policies = POLICIES;
  protected readonly icons = POLICY_ICONS;
  protected readonly cityCount = CITIES.length;
  protected readonly cities = computed(() => {
    const lang = this.i18n.lang();
    return [...CITIES].sort((a, b) => a.name[lang].localeCompare(b.name[lang], lang));
  });

  /** looking → choose → playing, or missing when there is no such room. */
  protected readonly step = signal<'looking' | 'choose' | 'playing' | 'missing'>('looking');
  protected readonly problem = signal('aud.err.not_found');
  protected readonly busy = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({ cityId: 'skopje' });

  private readonly cityId = signal<string | null>(null);
  protected readonly city = computed(() => CITIES.find((c) => c.id === this.cityId()) ?? null);
  /** Your votes; null until you vote for the first time. */
  protected readonly ballot = signal<readonly PolicyId[] | null>(null);

  protected readonly state = this.room.state;
  protected readonly game = computed(() => this.state()?.game ?? null);
  protected readonly myRank = computed(() => this.state()?.result?.cities.find((c) => c.cityId === this.cityId()) ?? null);

  private readonly finished = computed(() => this.state()?.status === 'finished');

  /** How your city is doing. */
  protected readonly cityNow = computed(() => {
    const c = this.game()?.cities.find((x) => x.id === this.cityId());
    return c ? { infected: c.I, load: c.capacity > 0 ? c.hospitalized / c.capacity : 0, overloaded: c.overloaded } : null;
  });

  protected readonly rows = computed(() => {
    const s = this.state();
    const mine = this.ballot() ?? [];
    return POLICIES.map((p) => ({
      ...p,
      mine: mine.includes(p.id),
      on: s?.game?.active[p.id] ?? false,
      share: s?.votes.measures.find((m) => m.policyId === p.id)?.share ?? 0,
    }));
  });

  constructor() {
    effect(() => {
      const code = this.roomCode();
      untracked(() => void this.open(code));
    });
    // The result replaces the long list of votes, so somebody who scrolled down would see an empty page.
    effect(() => {
      if (this.finished()) window.scrollTo(0, 0);
    });
  }

  private async open(code: string): Promise<void> {
    if (!this.room.enabled) return this.fail('server');
    const mayorId = this.room.storedMayor(code);
    if (mayorId) {
      // The page was reloaded: be the same mayor again, without asking.
      const back = await this.enter(null, mayorId);
      if (back.ok) return;
      if (back.error === 'server') return this.fail(back.error);
    }
    const answer = await this.room.look(code);
    if (!answer.ok) return this.fail(answer.error);
    if (answer.status === 'finished') return this.fail('refused_over');
    this.form.setValue({ cityId: emptiestCity(answer.cityMayors) });
    this.step.set('choose');
  }

  protected async join(): Promise<void> {
    this.busy.set(true);
    const answer = await this.enter(this.form.getRawValue().cityId, null);
    this.busy.set(false);
    if (!answer.ok) this.toast.show(this.i18n.t(errorKey(answer.error)), 'danger');
  }

  private async enter(cityId: string | null, mayorId: string | null): Promise<JoinAnswer> {
    const answer = await this.room.join(this.roomCode(), cityId, mayorId);
    if (answer.ok) {
      this.cityId.set(answer.cityId);
      this.ballot.set(answer.ballot);
      this.step.set('playing');
    }
    return answer;
  }

  protected toggle(id: PolicyId): Promise<void> {
    const mine = this.ballot() ?? [];
    return this.vote(mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id]);
  }

  /** An empty list is a vote too: it counts against every measure. */
  protected async vote(next: readonly PolicyId[]): Promise<void> {
    const before = this.ballot();
    this.ballot.set(next);
    const answer = await this.room.vote(next);
    if (answer.ok) return;
    // Undo, unless something newer was tapped in the meantime.
    if (this.ballot() === next) this.ballot.set(before);
    this.toast.show(this.i18n.t(errorKey(answer.error)), 'danger');
  }

  private fail(error: string): void {
    this.problem.set(errorKey(error));
    this.step.set('missing');
  }
}

/** Suggests one of the cities with the fewest mayors, so the room spreads over the map. */
export function emptiestCity(cityMayors: Record<string, number>, random = Math.random): string {
  const mayors = (id: string) => cityMayors[id] ?? 0;
  const fewest = Math.min(...CITIES.map((c) => mayors(c.id)));
  const free = CITIES.filter((c) => mayors(c.id) === fewest);
  return free[Math.floor(random() * free.length)].id;
}
