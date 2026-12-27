// Pure cricket rules: no database or network, so they are easy to test.
export const TEAMS = [
  { name: 'Chennai Comets', players: ['Arun','Vikram','Karthik','Surya','Ravi','Manoj','Deepak','Ashwin','Naveen','Bala','Imran'] },
  { name: 'Mumbai Mavericks', players: ['Rohan','Ishan','Tilak','Nikhil','Sameer','Harsh','Kunal','Piyush','Jasprit','Akash','Varun'] },
];

export const newInnings = (innings = 1, target = null) => ({
  innings, target, runs: 0, wickets: 0, legalBalls: 0, striker: 0, nonStriker: 1, nextBatter: 2,
});

export const isInningsOver = (s) =>
  s.legalBalls >= 120 || s.wickets >= 10 || (s.target !== null && s.runs >= s.target);

export function randomOutcome(r = Math.random()) {
  if (r < 0.04) return { runs: 1, batterRuns: 0, extra: 'wide', wicket: false };
  if (r < 0.05) return { runs: 1, batterRuns: 0, extra: 'noball', wicket: false };
  if (r < 0.10) return { runs: 0, batterRuns: 0, extra: null, wicket: true };
  const table = [[0.42, 0], [0.73, 1], [0.81, 2], [0.82, 3], [0.93, 4], [1, 6]];
  const runs = table.find(([limit]) => (r - 0.10) / 0.90 < limit)?.[1] ?? 6;
  return { runs, batterRuns: runs, extra: null, wicket: false };
}

export function bowl(state, o) {
  const s = { ...state };
  const bat = TEAMS[(s.innings - 1) % 2];
  const field = TEAMS[s.innings % 2];
  const over = Math.floor(s.legalBalls / 6) + 1;
  const event = {
    innings: s.innings, over, ball: (s.legalBalls % 6) + 1,
    batter: bat.players[s.striker], bowler: field.players[10 - ((over - 1) % 5)],
    battingTeam: bat.name, ...o,
  };
  s.runs += o.runs;
  if (!o.extra) s.legalBalls += 1;
  if (o.wicket) {
    s.wickets += 1;
    s.striker = s.nextBatter;
    s.nextBatter += 1;
  } else if (!o.extra && o.runs % 2 === 1) {
    [s.striker, s.nonStriker] = [s.nonStriker, s.striker];
  }
  if (!o.extra && s.legalBalls % 6 === 0) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];
  return { state: s, event };
}

export const scoreOf = (s) => ({
  runs: s.runs, wickets: s.wickets, target: s.target,
  overs: `${Math.floor(s.legalBalls / 6)}.${s.legalBalls % 6}`,
  runRate: s.legalBalls ? Number(((s.runs * 6) / s.legalBalls).toFixed(2)) : 0,
});

const BUCKETS = ['0-5', '6-10', '11+'];
export const bucketOf = (runs) => BUCKETS[runs <= 5 ? 0 : runs <= 10 ? 1 : 2];
export const points = (picked, actual) => [10, 3, 0][Math.abs(BUCKETS.indexOf(picked) - BUCKETS.indexOf(actual))];
