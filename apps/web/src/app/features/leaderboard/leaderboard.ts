import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CITIES, type Difficulty, PATHOGENS } from '@viralnet/engine';
import { Auth } from '../../core/auth/auth';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { LeaderboardApi, type LeaderboardEntry } from '../command/leaderboard-api';

/**
 * /leaderboard (FR-10): each player's best Command Center game per difficulty.
 * Scores are computed by the server, which replays every game with the engine.
 */
@Component({
  selector: 'vn-leaderboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, TranslatePipe, LocalizedPipe, NumberPipe],
  templateUrl: './leaderboard.html',
  styleUrl: './leaderboard.css',
})
export class Leaderboard {
  protected readonly api = inject(LeaderboardApi);
  protected readonly auth = inject(Auth);

  protected readonly difficulties: Difficulty[] = ['easy', 'normal', 'hard'];
  protected readonly difficulty = signal<Difficulty>('normal');

  /** Reloads by itself when the difficulty tab changes; nothing is requested without an API. */
  protected readonly entries = httpResource<LeaderboardEntry[]>(
    () => (this.api.enabled ? this.api.url(this.difficulty(), 20) : undefined),
    { defaultValue: [] },
  );

  protected pathogenName(id: string) {
    return PATHOGENS.find((p) => p.id === id)?.name ?? { mk: id, en: id };
  }

  protected cityName(id: string) {
    return CITIES.find((c) => c.id === id)?.name ?? { mk: id, en: id };
  }

  protected isMe(entry: LeaderboardEntry): boolean {
    return entry.userId === this.auth.user()?.id;
  }
}
