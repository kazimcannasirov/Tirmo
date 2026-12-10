export function reputationScore(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.max(0, Math.min(5, value)) * 10) / 10
    : 5;
}

export function reduceReputation(value: unknown, penalty: number): number {
  return reputationScore(reputationScore(value) - penalty);
}

export function ratingPenalty(stars: number): number {
  return (5 - stars) / 10;
}
