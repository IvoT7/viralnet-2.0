import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CITIES, dailyChallenge, dailyDate, dayBefore, type Difficulty, isDailyDate, PATHOGENS } from '@viralnet/engine';
import { Auth } from '../../core/auth/auth';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { LeaderboardApi, type LeaderboardEntry } from '../command/leaderboard-api';

/**
 * /leaderboard (FR-10): each player's best Command Center game per difficulty, and the daily
 * challenge of today and yesterday (`?daily=2026-12-27` opens it, from the end screen).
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
  protected readonly today = dailyDate(new Date());
  protected readonly dailyDates = [this.today, dayBefore(this.today)];

  /** ?daily= from the address (component input binding). */
  readonly daily = input<string>();
  /** The open list: a difficulty, or the date of a daily challenge. Starts from the address, then follows the tabs. */
  protected readonly tab = linkedSignal<string>(() => {
    const date = this.daily();
    return isDailyDate(date) ? date : 'normal';
  });
  protected readonly challenge = computed(() => (isDailyDate(this.tab()) ? dailyChallenge(this.tab()) : null));

  /** Reloads by itself when the tab changes; nothing is requested without an API. */
  protected readonly entries = httpResource<LeaderboardEntry[]>(
    () => {
      if (!this.api.enabled) return undefined;
      const daily = this.challenge();
      return daily ? this.api.dailyUrl(daily.date) : this.api.url(this.tab() as Difficulty, 20);
    },
    { defaultValue: [] },
  );

  protected pathogenName(id: string) {
    return PATHOGENS.find((p) => p.id === id)?.name ?? { mk: id, en: id };
  }

  protected cityName(id: string) {
    return CITIES.find((c) => c.id === id)?.name ?? { mk: id, en: id };
  }

  /** Today's challenge is still open, so the server shows its games only to the player who made them. */
  protected canWatch(entry: LeaderboardEntry): boolean {
    const c = dailyChallenge(this.today);
    const sameGame =
      entry.seed === c.seed &&
      entry.pathogen === c.pathogenId &&
      entry.originCityId === c.originCityId &&
      entry.difficulty === c.difficulty;
    return !sameGame || this.isMe(entry);
  }

  protected isMe(entry: LeaderboardEntry): boolean {
    return entry.userId === this.auth.user()?.id;
  }
}
