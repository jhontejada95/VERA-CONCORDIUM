import type { AttestationNode, PolicyEvaluation, PolicyStatusKind } from '@/types/vera';

export type Tone = 'ok' | 'warn' | 'bad';

export function statusTone(status: PolicyStatusKind | undefined): Tone {
  switch (status) {
    case 'ELIGIBLE':
      return 'ok';
    case 'INCOMPLETE':
      return 'warn';
    default:
      return 'bad';
  }
}

export const TONE_TEXT: Record<Tone, string> = { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad' };
export const TONE_BG: Record<Tone, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad' };
export const TONE_BORDER: Record<Tone, string> = { ok: 'border-ok', warn: 'border-warn', bad: 'border-bad' };

/** Node ids the policy engine names in its reason / failing checks (e.g. the tampered batch). */
export function implicatedNodeIds(evaluation: PolicyEvaluation | undefined, lineage: readonly AttestationNode[]): Set<string> {
  const ids = new Set<string>();
  if (!evaluation) return ids;
  const haystack = [evaluation.reason, ...evaluation.checks.filter((c) => !c.passed).map((c) => c.detail)].join(' ');
  lineage.forEach((node) => {
    if (haystack.includes(node.node_id)) ids.add(node.node_id);
  });
  return ids;
}

/** All ancestors of a node following parent_ids (settlement → policy → … → source). */
export function ancestorsOf(nodeId: string, lineage: readonly AttestationNode[]): Set<string> {
  const byId = new Map(lineage.map((n) => [n.node_id, n]));
  const out = new Set<string>();
  const stack = [nodeId];
  while (stack.length) {
    const id = stack.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    byId.get(id)?.parent_ids.forEach((p) => stack.push(p));
  }
  return out;
}

/** Recovery limit used by the home_air threshold rule (read from the check, never hardcoded). */
export function recoveryLimit(evaluation: PolicyEvaluation | undefined): number | null {
  const check = evaluation?.checks.find((c) => c.name === 'home_air_environmental_threshold');
  const expected = check?.expected as Record<string, unknown> | undefined;
  const value = expected?.recovery_max_raw;
  return typeof value === 'number' ? value : null;
}
