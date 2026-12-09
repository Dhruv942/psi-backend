export function isQualified(candidate, thresholds) {
  return candidate.partA != null && candidate.partB != null && candidate.partA >= thresholds.partAMin && candidate.partB >= thresholds.partBMin;
}

export function rankRows(rows) {
  const sorted = [...rows].sort((a, b) => b.total - a.total);
  let previous = null; let rank = 0;
  return sorted.map((row, index) => {
    if (row.total !== previous) { rank = index + 1; previous = row.total; }
    const higherCount = sorted.filter(x => x.total > row.total).length;
    const equalCount = sorted.filter(x => x.total === row.total).length;
    return { ...row, rank, higherCount, equalCount };
  });
}
