export function ballSymbol(b) {
  if (b.wicket) return 'W';
  if (b.extraType === 'wide') return b.extraRuns > 1 ? `${b.extraRuns}Wd` : 'Wd';
  if (b.extraType === 'noball') return b.batRuns ? `${b.runs}Nb` : 'Nb';
  if (b.extraType === 'bye') return `${b.extraRuns}B`;
  if (b.extraType === 'legbye') return `${b.extraRuns}Lb`;
  return b.runs === 0 ? '•' : String(b.runs);
}

export const ballKind = (b) => {
  if (b.wicket) return 'wicket';
  if (b.batRuns === 6) return 'six';
  if (b.batRuns === 4) return 'four';
  if (b.extraType) return 'extra';
  return b.runs === 0 ? 'dot' : 'plain';
};

export function ballHeadline(b) {
  const who = b.bowler && b.batter ? `${b.bowler} to ${b.batter}` : b.batter || b.bowler || 'Live update';
  if (b.wicket) return `${who} — OUT (${b.dismissal || 'out'})`;
  if (b.extraType === 'wide') return `${who} — Wide`;
  if (b.extraType === 'noball') return `${who} — No-ball`;
  if (b.extraType === 'bye') return `${who} — ${b.extraRuns} bye(s)`;
  if (b.extraType === 'legbye') return `${who} — ${b.extraRuns} leg bye(s)`;
  if (b.batRuns === 6) return `${who} — SIX!`;
  if (b.batRuns === 4) return `${who} — FOUR!`;
  if (b.runs === 0) return `${who} — dot ball`;
  return `${who} — ${b.runs} run${b.runs === 1 ? '' : 's'}`;
}
