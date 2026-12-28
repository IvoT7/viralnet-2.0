import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CITIES, type EnsembleResult, PATHOGENS } from '@viralnet/engine';
import { API_URL } from '../../core/api/api-url';
import { Diseases } from '../../core/api/diseases';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { ToastService } from '../../shared/toast';
import type { LeaderboardEntry } from '../command/leaderboard-api';
import { ACHIEVEMENT_ICONS, AchievementsApi, type AchievementStatus } from './achievements-api';
import { ProfileStats } from './profile-stats';
import type { SavedScenario } from '../lab/scenario-api';
import { ScenarioApi } from '../lab/scenario-api';

/** One earlier server run of a saved scenario (`simulation_runs`), as GET /api/scenarios/:id/runs returns it. */
export interface ScenarioRunRecord {
  id: string;
  scenarioId: string;
  runs: number;
  results: EnsembleResult['summary'];
  createdAt: string;
}

/** One finished multiplayer game, as GET /api/multiplayer/mine returns it (apps/server/src/multiplayer/played-games.ts). */
export interface PlayedGame {
  id: string;
  mode: 'versus' | 'computer' | 'audience';
  pathogen: string | null;
  createdAt: string;
  side: 'ministry' | 'virus';
  score: number;
  /** null in audience mode. */
  won: boolean | null;
  /** The other player's name; null in audience mode, for the computer and when that account is gone. */
  opponent: string | null;
  /** Audience mode: the most people who voted in one count. */
  voters: number | null;
}

/** /profile (authGuard): who you are, your games (alone and with others), the scenarios you saved and their server runs (FR-02). */
@Component({
  selector: 'vn-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, DatePipe, LocalizedPipe, NumberPipe, ProfileStats],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
  providers: [Diseases],
})
export class Profile {
  protected readonly auth = inject(Auth);
  private readonly api = inject(ScenarioApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18n);

  /** Signal-based HTTP: loads on start, `.reload()` after a delete. */
  private readonly apiUrl = inject(API_URL);
  protected readonly scenarios = httpResource<SavedScenario[]>(() => `${this.apiUrl}/scenarios/mine`, {
    defaultValue: [],
  });

  /** All achievements, earned or not. Asking also saves any you have just earned. */
  private readonly achievementsUrl = inject(AchievementsApi).url;
  protected readonly achievements = httpResource<AchievementStatus[]>(() => this.achievementsUrl, { defaultValue: [] });
  protected readonly earnedCount = computed(() => this.achievements.value().filter((a) => a.earned).length);
  protected readonly icons = ACHIEVEMENT_ICONS;

  /** Your Command Center games, newest first. */
  protected readonly games = httpResource<LeaderboardEntry[]>(() => `${this.apiUrl}/leaderboard/mine`, { defaultValue: [] });

  /** The names of the diseases in multiplayer games, which can also be ones an admin added. */
  protected readonly diseases = inject(Diseases);

  /** Your finished Virus vs Ministry and audience games, newest first. */
  protected readonly played = httpResource<PlayedGame[]>(() => `${this.apiUrl}/multiplayer/mine`, { defaultValue: [] });

  /** The scenario whose server runs are open; only that one is loaded. */
  protected readonly openRuns = signal<string | null>(null);
  protected readonly runs = httpResource<ScenarioRunRecord[]>(
    () => {
      const id = this.openRuns();
      return id ? `${this.apiUrl}/scenarios/${encodeURIComponent(id)}/runs` : undefined;
    },
    { defaultValue: [] },
  );

  protected toggleRuns(s: SavedScenario): void {
    this.openRuns.update((open) => (open === s.id ? null : s.id));
  }

  protected pathogenName(id: string) {
    return PATHOGENS.find((p) => p.id === id)?.name ?? { mk: id, en: id };
  }

  protected cityName(id: string) {
    return CITIES.find((c) => c.id === id)?.name ?? { mk: id, en: id };
  }

  protected remove(s: SavedScenario): void {
    this.api.remove(s.id).subscribe({
      next: () => {
        this.toast.show(this.i18n.t('saved.deleted'), 'success');
        this.scenarios.reload();
      },
      error: () => this.toast.show(this.i18n.t('saved.offline'), 'danger'),
    });
  }

  protected logout(): void {
    this.auth.logout();
    this.toast.show(this.i18n.t('auth.loggedOut'), 'info');
    void this.router.navigateByUrl('/');
  }
}
