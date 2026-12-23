import type { MutationKind, PolicyId } from '@viralnet/engine';

/** Icons of the measures, shared by the Command Center and Virus vs Ministry. */
export const POLICY_ICONS: Record<PolicyId, string> = {
  masks: '😷',
  testing: '🧪',
  distancing: '🚫',
  schools: '🏫',
  travel: '🚌',
  lockdown: '🔒',
  hospitals: '🏥',
  vaccination: '💉',
  campaign: '📣',
};

export const VARIANT_ICONS: Record<MutationKind, string> = { contagious: '⚡', deadly: '☠', escape: '🛡' };
