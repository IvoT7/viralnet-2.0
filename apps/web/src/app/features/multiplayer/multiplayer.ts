import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CITIES,
  createWorld,
  type Difficulty,
  type GameEvent,
  getPathogen,
  MUTATION_RULES,
  MUTATIONS,
  type MutationKind,
  POLICIES,
  type PolicyDef,
  type Side,
  VIRUS_RULES,
} from '@viralnet/engine';
import { Diseases } from '../../core/api/diseases';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { ToastService } from '../../shared/toast';
import { MapView3d } from '../command/map-view';
import { newsText } from '../command/news-text';
import { POLICY_ICONS, VARIANT_ICONS } from '../command/policy-icons';
import { type Ack, type HistoryEntry, VersusService, type VersusMove } from './versus.service';

/**
 * /multiplayer: Virus vs Ministry (FR-11–13). Lobby → waiting room → live game, all driven by the
 * server's updates. `?code=ABCDE` (component input binding) fills in an invite.
 */
@Component({
  selector: 'vn-multiplayer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, LocalizedPipe, NumberPipe, MapView3d],
  providers: [Diseases, VersusService],
  templateUrl: './multiplayer.html',
  styleUrl: './multiplayer.css',
})
export class Multiplayer {
  protected readonly versus = inject(VersusService);
  protected readonly auth = inject(Auth);
  protected readonly i18n = inject(I18n);
  private readonly toast = inject(ToastService);

  /** ?code= from an invite link. */
  readonly code = input<string>();

  protected readonly diseases = inject(Diseases);
  protected readonly cities = [...CITIES].sort((a, b) => b.population - a.population);
  protected readonly policies = POLICIES;
  protected readonly icons = POLICY_ICONS;
  protected readonly variantIcons = VARIANT_ICONS;
  protected readonly mutationKinds = Object.keys(MUTATIONS) as MutationKind[];
  protected readonly difficulties: Difficulty[] = ['easy', 'normal', 'hard'];
  protected readonly sides: Side[] = ['ministry', 'virus'];
  protected readonly rules = VIRUS_RULES;

  // New game form
  protected readonly pathogenId = signal('covid19');
  protected readonly originId = signal('skopje');
  protected readonly difficulty = signal<Difficulty>('normal');
  protected readonly side = signal<Side>('ministry');
  private readonly wantsComputer = signal(false);
  /** Without an account you can only play against the computer. */
  protected readonly computer = computed(() => this.wantsComputer() || !this.auth.isLoggedIn());
  /** From this R₀ the Ministry has almost no chance, whatever it does (measles, Disease X). */
  protected readonly tooFast = computed(() => (this.diseases.find(this.pathogenId())?.r0 ?? 0) >= 4.5);
  protected readonly joinCode = signal('');
  protected readonly busy = signal(false);
  /** The city the Virus picked, on the map or in the list (a keyboard can't click the map). */
  protected readonly target = signal<string | null>(null);

  protected readonly state = this.versus.state;
  protected readonly game = computed(() => this.state()?.game ?? null);

  private readonly previewCities = createWorld({ disease: getPathogen('covid19'), originCityId: 'skopje', initialInfected: 0 }).cities;
  protected readonly mapCities = computed(() => this.game()?.cities.map((c) => ({ ...c, history: [] })) ?? this.previewCities);
  protected readonly travelFactor = computed(() => {
    const active = this.game()?.active;
    return active ? (active.travel ? 0.2 : 1) * (active.lockdown ? 0.3 : 1) : 1;
  });
  protected readonly myRole = computed(() => this.versus.side() ?? 'spectator');

  private readonly finished = computed(() => this.state()?.status === 'finished');

  constructor() {
    // The winner appears at the top of the page.
    effect(() => {
      if (this.finished()) window.scrollTo(0, 0);
    });
    effect(() => {
      if (this.versus.lost()) this.toast.show(this.i18n.t('mp.lost'), 'danger', 6000);
    });
    effect(() => {
      const code = this.code();
      if (code) this.joinCode.set(code.toUpperCase().slice(0, 5));
    });
  }

  protected chooseOpponent(computer: boolean): void {
    this.wantsComputer.set(computer);
  }

  protected async create(): Promise<void> {
    const setup = { pathogenId: this.pathogenId(), originCityId: this.originId(), difficulty: this.difficulty() };
    await this.run(() => this.versus.create(setup, this.side(), this.computer()));
  }

  protected async join(): Promise<void> {
    await this.run(() => this.versus.join(this.joinCode().trim().toUpperCase()));
  }

  protected async watch(): Promise<void> {
    await this.run(() => this.versus.watch(this.joinCode().trim().toUpperCase()));
  }

  protected async start(): Promise<void> {
    await this.run(() => this.versus.start());
  }

  protected async leave(): Promise<void> {
    this.target.set(null);
    await this.versus.leave();
  }

  protected async move(move: VersusMove): Promise<void> {
    const ack = await this.versus.act(move);
    if (!ack.ok) this.toast.show(this.errorText(ack.error), 'danger');
    else if (move.type === 'outbreak') this.target.set(null);
  }

  protected togglePolicy(p: PolicyDef): void {
    void this.move({ type: 'policy', policyId: p.id });
  }

  protected selectCity(id: string | null): void {
    if (this.myRole() === 'virus' && this.state()?.status === 'running') this.target.set(id);
  }

  protected canMutate(kind: MutationKind): boolean {
    const g = this.game();
    return (
      !!g &&
      this.myRole() === 'virus' &&
      g.day >= MUTATION_RULES.firstDay &&
      g.virusPoints >= VIRUS_RULES.mutationCost &&
      !g.variants.some((v) => v.kind === kind)
    );
  }

  protected async copyLink(code: string): Promise<void> {
    const link = `${location.origin}/multiplayer?code=${code}`;
    try {
      await navigator.clipboard.writeText(link);
      this.toast.show(this.i18n.t('mp.linkCopied'), 'success');
    } catch {
      this.toast.show(link, 'info', 6000);
    }
  }

  /** One line of the move history, e.g. "Ana: Face masks on". */
  protected historyText(h: HistoryEntry): string {
    const a = h.action;
    const what =
      a.type === 'policy'
        ? this.i18n.t(h.on ? 'mp.h.on' : 'mp.h.off', { policy: this.i18n.t(`policy.${a.policyId}`) })
        : a.type === 'outbreak'
          ? this.i18n.t('mp.h.outbreak', { city: this.i18n.pick(this.cityName(a.cityId)) })
          : this.i18n.t('mp.h.mutate', { variant: this.i18n.t(`variant.${a.kind}`) });
    return `${this.playerName(h.side, h.name)}: ${what}`;
  }

  /** The computer and guests have no name on the server, so it is written here in the right language. */
  protected playerName(side: Side, name: string | undefined): string {
    return this.state()?.computer === side ? this.i18n.t('mp.computer') : name || this.i18n.t('mp.guest');
  }

  protected cityName(id: string) {
    return CITIES.find((c) => c.id === id)?.name ?? { mk: id, en: id };
  }

  protected newsText(e: GameEvent): string {
    return newsText(this.i18n, e);
  }

  private async run(action: () => Promise<Ack>): Promise<void> {
    this.busy.set(true);
    const ack = await action();
    this.busy.set(false);
    if (!ack.ok) this.toast.show(this.errorText(ack.error), 'danger');
  }

  private errorText(error: string): string {
    const key = `mp.err.${error}`;
    const text = this.i18n.t(key);
    return text === key ? this.i18n.t('mp.err.server') : text;
  }
}
