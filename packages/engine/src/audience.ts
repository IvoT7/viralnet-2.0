import { dailyCost, type GameEvent, type GameState, getPolicy, POLICIES, type PolicyId, togglePolicy } from './game.js';
import type { WorldState } from './world.js';

/**
 * Audience mode: a whole room plays one Command Center game. Everyone is the mayor of a city and
 * says which measures they support. Every few days the votes are counted, and a measure is on for
 * the whole country when more than half of the voters support it.
 */
export const AUDIENCE_RULES = {
  /** The votes are counted on day 0, 10, 20… */
  voteEveryDays: 10,
  /** A measure needs more than this share of the voters. */
  majority: 0.5,
} as const;

/** The measures one mayor supports. An empty list is a vote against all of them. */
export type Ballot = readonly PolicyId[];

export interface VoteCount {
  /** How many mayors have voted; the ones who haven't are not counted. */
  voters: number;
  /** Votes for each measure and their share of the voters (0..1), in the order of POLICIES. */
  measures: { policyId: PolicyId; votes: number; share: number }[];
}

export function countVotes(ballots: readonly Ballot[]): VoteCount {
  const voters = ballots.length;
  return {
    voters,
    measures: POLICIES.map((p) => {
      const votes = ballots.filter((b) => b.includes(p.id)).length;
      return { policyId: p.id, votes, share: voters > 0 ? votes / voters : 0 };
    }),
  };
}

export function isVoteDay(day: number): boolean {
  return day % AUDIENCE_RULES.voteEveryDays === 0;
}

/**
 * Switches the measures to what the majority wants. Nobody voted: nothing changes. The most
 * popular measures go first, so if the money runs out it is the least popular one that waits.
 * A measure that can't be switched on yet (vaccines) is tried again at the next count.
 */
export function applyVotes(game: GameState, count: VoteCount): GameEvent[] {
  if (count.voters === 0) return [];
  const wanted = count.measures.filter((m) => m.share > AUDIENCE_RULES.majority).sort((a, b) => b.share - a.share);
  const off = count.measures.filter((m) => game.active[m.policyId] && !wanted.includes(m));
  const on = wanted.filter((m) => !game.active[m.policyId]);
  const events: GameEvent[] = [];
  for (const { policyId } of [...off, ...on]) {
    // togglePolicy only asks for the price of this one measure, but they all have to be paid together.
    const starts = !game.active[policyId];
    if (starts && dailyCost(game.active) + getPolicy(policyId).costPerDay > game.budget) continue;
    const result = togglePolicy(game, policyId);
    if (result.ok) events.push(result.event);
  }
  return events;
}

export interface CityRank {
  cityId: string;
  /** 1 = the smallest share of people infected. Equal shares get the same place. */
  rank: number;
  infectedShare: number;
  deaths: number;
}

/** The mayors' own ranking at the end: which cities kept the most people healthy. */
export function rankCities(world: WorldState): CityRank[] {
  const rows = world.cities
    .map((c) => ({ cityId: c.id, infectedShare: c.cumulativeInfected / c.population, deaths: c.D }))
    .sort((a, b) => a.infectedShare - b.infectedShare);
  return rows.map((row) => ({ ...row, rank: 1 + rows.findIndex((r) => r.infectedShare === row.infectedShare) }));
}
