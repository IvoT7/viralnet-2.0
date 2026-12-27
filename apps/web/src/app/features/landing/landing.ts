import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CITIES, PATHOGENS } from '@viralnet/engine';
import { LocalizedPipe, NumberPipe, TranslatePipe } from '../../core/i18n/pipes';
import { STATE_COLORS } from '../../core/theme';
import { CountUpDirective } from '../../shared/count-up.directive';
import { RevealDirective } from '../../shared/reveal.directive';
import { HeroSim, type HeroCounts } from './hero-sim';

interface Mode {
  key: string;
  icon: string;
  link?: string;
  status: 'live' | 'phase3' | 'phase4';
}

interface Phase {
  key: string;
  status: 'done' | 'now' | 'next';
}

@Component({
  selector: 'vn-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, LocalizedPipe, NumberPipe, HeroSim, CountUpDirective, RevealDirective],
  templateUrl: './landing.html',
  styleUrl: './landing.css',
})
export class Landing {
  protected readonly colors = STATE_COLORS;
  protected readonly counts = signal<HeroCounts>({ S: 0, E: 0, I: 0, R: 0 });
  protected readonly pathogens = PATHOGENS;
  protected readonly cityCount = CITIES.length;

  protected readonly states = [
    { key: 'S', color: STATE_COLORS.S },
    { key: 'E', color: STATE_COLORS.E },
    { key: 'I', color: STATE_COLORS.I },
    { key: 'R', color: STATE_COLORS.R },
    { key: 'D', color: STATE_COLORS.D },
  ] as const;

  protected readonly modes: Mode[] = [
    { key: 'command', icon: 'map', link: '/command', status: 'live' },
    { key: 'lab', icon: 'lab', link: '/lab', status: 'live' },
    { key: 'multi', icon: 'versus', link: '/multiplayer', status: 'live' },
    { key: 'data', icon: 'data', link: '/data', status: 'live' },
  ];

  protected readonly phases: Phase[] = [
    { key: 'phase0', status: 'done' },
    { key: 'phase1', status: 'done' },
    { key: 'phase2', status: 'done' },
    { key: 'phase3', status: 'done' },
    { key: 'phase4', status: 'done' },
    { key: 'phase5', status: 'now' },
  ];

  protected readonly stack = [
    'Angular 22',
    'TypeScript',
    'Signals',
    'RxJS',
    'Reactive Forms',
    'Web Workers',
    'deck.gl',
    'Apache ECharts',
    'NestJS',
    'PostgreSQL',
    'Socket.IO',
    'Vitest',
    'GitHub Actions',
  ];

  protected readonly team = [
    { name: 'Иво Сарџовски-Теовски', initials: 'ИС', role: 'team.ivo' },
    { name: 'Константин Пандиловски', initials: 'КП', role: 'team.konstantin' },
  ];

  protected onCounts(counts: HeroCounts): void {
    this.counts.set(counts);
  }
}
