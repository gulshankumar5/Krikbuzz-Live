export const MATCH_ID = 'demo';

export const TEAMS = [
  {
    name: 'India',
    short: 'IND',
    flag: 'https://flagcdn.com/w80/in.png',
    captain: 'S. Yadav',
    players: [
      'Y. Jaiswal', 'S. Gill', 'V. Kohli', 'S. Yadav', 'R. Pant',
      'H. Pandya', 'R. Jadeja', 'A. Patel', 'K. Yadav', 'J. Bumrah', 'M. Siraj',
    ],
  },
  {
    name: 'Australia',
    short: 'AUS',
    flag: 'https://flagcdn.com/w80/au.png',
    captain: 'M. Marsh',
    players: [
      'T. Head', 'M. Marsh', 'S. Smith', 'G. Maxwell', 'M. Stoinis',
      'T. David', 'J. Inglis', 'P. Cummins', 'M. Starc', 'A. Zampa', 'J. Hazlewood',
    ],
  },
];

export const battingTeam = (innings) => TEAMS[innings - 1];
export const bowlingTeam = (innings) => TEAMS[2 - innings];

export const demoMatchInfo = (oversPerInnings) => ({
  id: MATCH_ID,
  title: `${TEAMS[0].name} vs ${TEAMS[1].name} — Demo T20`,
  format: 'T20',
  venue: 'M. Chinnaswamy Stadium, Bengaluru',
  source: 'simulator',
  teams: TEAMS.map(({ name, short, flag, captain }) => ({ name, short, flag, captain })),
  oversPerInnings,
  status: 'DEMO',
});
