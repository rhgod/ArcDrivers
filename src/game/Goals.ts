/** The next score worth chasing: the player's own record, then the player just above it on the table. */
export type Rival = { name: string; score: number };

const number = (value: number): string => value.toLocaleString('tr-TR');
const shout = (name: string): string => name.toLocaleUpperCase('tr-TR');

/** The closest rival whose best is still ahead of `score`. */
export function nextRival(rivals: Rival[], score: number): Rival | undefined {
  let next: Rival | undefined;
  for (const rival of rivals) if (rival.score >= score && (!next || rival.score < next.score)) next = rival;
  return next;
}

/** The line under a finished run's score. `best` is the record from before this run. */
export function resultNote(score: number, best: number, rivals: Rival[]): string {
  if (score <= best) return `REKORUNA ${number(best - score + 1)} PUAN KALDI`;
  const rival = nextRival(rivals, score);
  return rival ? `REKOR! SIRADAKİ: ${shout(rival.name)} +${number(rival.score - score + 1)}` : 'KENDİ REKORUN!';
}

export type Milestone = { score: number; message: string };

/** What a run can pass on its way up, lowest first. Only rivals above the record, so they are not passed every run. */
export function milestones(best: number, rivals: Rival[]): Milestone[] {
  if (!best) return []; // A first run has nothing to beat yet
  return [
    { score: best, message: 'YENİ REKOR!' },
    ...rivals.filter((rival) => rival.score > best).map((rival) => ({ score: rival.score, message: `${shout(rival.name)} GEÇİLDİ!` })),
  ].sort((a, b) => a.score - b.score);
}
