// Answers are computed here from stored balls, so the AI never supplies a number.
export const INTENTS = ['score','run_rate','target','top_scorer','top_wicket_taker','player_runs','fours','sixes','unsupported'];
export const REFUSAL = "I can't answer that from this match's data. Ask about the score, run rate, target, top scorer, wickets, fours or sixes.";

const best = (totals) => {
  const max = Math.max(0, ...Object.values(totals));
  return { max, names: Object.keys(totals).filter((n) => totals[n] === max).join(' and ') };
};
const tally = (balls, key, value) =>
  balls.reduce((t, b) => ({ ...t, [b[key]]: (t[b[key]] ?? 0) + value(b) }), {});

export function answerFrom(intent, player, balls) {
  const last = balls.at(-1);
  if (intent === 'unsupported' || !INTENTS.includes(intent)) return REFUSAL;
  if (!last) return 'No balls have been bowled yet.';
  const s = last.score;
  const runs = tally(balls, 'batter', (b) => b.batterRuns);
  if (intent === 'score') return `${last.battingTeam} are ${s.runs}/${s.wickets} after ${s.overs} overs.`;
  if (intent === 'run_rate') return `The current run rate is ${s.runRate}.`;
  if (intent === 'target') return s.target ? `The target is ${s.target}.` : 'No target yet: this is the first innings.';
  if (intent === 'top_scorer') {
    const t = best(runs);
    return `Top scorer: ${t.names} with ${t.max} runs.`;
  }
  if (intent === 'top_wicket_taker') {
    const t = best(tally(balls, 'bowler', (b) => (b.wicket ? 1 : 0)));
    return t.max ? `Most wickets: ${t.names} with ${t.max}.` : 'No wickets have fallen yet.';
  }
  if (intent === 'player_runs') return player in runs ? `${player} has ${runs[player]} runs.` : `I have no batting data for that player.`;
  const value = intent === 'fours' ? 4 : 6;
  return `${balls.filter((b) => b.batterRuns === value).length} ${intent} have been hit in this match.`;
}

export const templateLine = (b) => {
  const what = b.wicket ? 'OUT!' : b.extra ? `${b.extra}.` : ['no run.','one run.','two runs.','three runs.','FOUR!','','SIX!'][b.batterRuns];
  return `${b.bowler} to ${b.batter}, ${what}`;
};

export function highlightsOf(balls) {
  const scorer = best(tally(balls, 'batter', (b) => b.batterRuns));
  const bowler = best(tally(balls, 'bowler', (b) => (b.wicket ? 1 : 0)));
  const count = (n) => balls.filter((b) => b.batterRuns === n).length;
  return [
    `Top scorer: ${scorer.names} (${scorer.max} runs).`,
    bowler.max ? `Best bowling: ${bowler.names} (${bowler.max} wickets).` : 'No wickets fell.',
    `Boundaries: ${count(4)} fours and ${count(6)} sixes.`,
  ];
}
