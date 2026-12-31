export type PickDecision = "keep" | "skip";

export function nextUnreviewed(
  selected: number,
  count: number,
  decisions: Partial<Record<number, PickDecision>>,
) {
  for (let step = 1; step < count; step++) {
    const index = (selected + step) % count;
    if (!decisions[index]) return index;
  }
  return selected;
}
