export function labelDiff(current: readonly string[], next: readonly string[]) {
  const currentSet = new Set(current);
  const nextSet = new Set(next);
  return {
    labelsAdd: next.filter((label) => !currentSet.has(label)),
    labelsRemove: current.filter((label) => !nextSet.has(label)),
  };
}

export function filterLabels(labels: readonly string[], query: string): string[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return [...labels];
  return labels.filter((label) => label.toLowerCase().includes(needle));
}

export function hasExactLabel(labels: readonly string[], query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return false;
  return labels.some((label) => label.toLowerCase() === needle);
}

export function applyLabelChange(
  current: readonly string[],
  add: readonly string[],
  remove: readonly string[],
): string[] {
  const removed = new Set(remove);
  const next = current.filter((label) => !removed.has(label));
  for (const label of add) {
    if (!next.includes(label)) next.push(label);
  }
  return next;
}

export function labelChangeToast(add: readonly string[], remove: readonly string[]): string {
  const parts: string[] = [];
  if (add.length === 1) parts.push(`Added label "${add[0]}"`);
  else if (add.length > 1) parts.push(`Added ${add.length} labels`);
  if (remove.length === 1) parts.push(`Removed label "${remove[0]}"`);
  else if (remove.length > 1) parts.push(`Removed ${remove.length} labels`);
  return parts.join(" and ");
}
