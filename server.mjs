import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json());

const ADMIN_SECRET = process.env.ADMIN_SECRET || "SIRAJ2026";

function verifyAdmin(req, res, next) {
  const key = req.headers['x-admin-key'];
  if (key !== ADMIN_SECRET) {
    return res.status(403).json({ message: "Invalid Admin Key" });
  }
  next();
}

let localMatches = [
  {
    id: "local_1",
    leagueName: "DDU Super Cup",
    isLocal: true,
    homeTeam: "Management",
    awayTeam: "COTM",
    homeLogo: "",
    awayLogo: "",
    homeScore: 0,
    awayScore: 2,
    status: "LIVE",
    timeOrMinute: "68'",
    venue: "DDU Main Pitch",
    videoUrl: ""
  }
];

let knockouts = [
  { id: "k1", round: "QUARTERS", team1: "Management", score1: 4, team2: "Journalism", score2: 1 },
  { id: "k2", round: "QUARTERS", team1: "COTM", score1: 2, team2: "Civil Eng", score2: 1 },
  { id: "k3", round: "SEMIS", team1: "Management", score1: 3, team2: "Bio Statistics", score2: 0 },
  { id: "k4", round: "FINAL", team1: "Management", score1: 0, team2: "COTM", score2: 2 }
];

let playerStats = [
  { id: "p1", rank: 1, name: "Babi", team: "Management", position: "MID", goals: 7, assists: 3 },
  { id: "p2", rank: 2, name: "Yishak B.", team: "Electrical Eng", position: "FWD", goals: 7, assists: 2 }
];

let newsList = [
  {
    id: "n1",
    title: "DDU Super Cup Final!",
    body: "Taphni xumuraa Management fi COTM gidduutti sa'aatii 9:00 irratti ni gaggeeffama.",
    imageUrl: "",
    date: "Har'a"
  }
];

// Liigota Addunyaa Shanan (ESPN API - 100% Bilisa & Yeroo Hunda Hojjata)
const ESPN_LEAGUES = [
  { slug: "eng.1", name: "Premier League" },
  { slug: "uefa.champions", name: "UEFA Champions League" },
  { slug: "esp.1", name: "La Liga" },
  { slug: "eng.league_cup", name: "Carabao Cup" },
  { slug: "ita.1", name: "Serie A" }
];

app.get('/api/matches', async (req, res) => {
  try {
    const requests = ESPN_LEAGUES.map(lg =>
      fetch("https://espn.com" + "/apis/site/v2/sports/soccer/" + lg.slug + "/scoreboard")
        .then(r => r.json())
        .then(data => {
          if (!data || !Array.isArray(data.events)) return [];
          return data.events.slice(0, 6).map(ev => {
            const comp = ev.competitions && ev.competitions[0];
            const home = comp && comp.competitors && comp.competitors.find(c => c.homeAway === "home");
            const away = comp && comp.competitors && comp.competitors.find(c => c.homeAway === "away");
            const state = ev.status && ev.status.type && ev.status.type.state;
            let status = "UPCOMING";
            if (state === "in") status = "LIVE";
            else if (state === "post") status = "FT";

            return {
              id: "world_" + ev.id,
              leagueName: lg.name,
              isLocal: false,
              homeTeam: (home && home.team && home.team.shortDisplayName) || "Home",
              awayTeam: (away && away.team && away.team.shortDisplayName) || "Away",
              homeLogo: (home && home.team && home.team.logo) || "",
              awayLogo: (away && away.team && away.team.logo) || "",
              homeScore: home && home.score ? parseInt(home.score) : 0,
              awayScore: away && away.score ? parseInt(away.score) : 0,
              status: status,
              timeOrMinute: (ev.status && ev.status.type && ev.status.type.shortDetail) || "TBD",
              venue: (comp && comp.venue && comp.venue.fullName) || "",
              videoUrl: ""
            };
          });
        })
        .catch(() => [])
    );

    const results = await Promise.all(requests);
    const worldMatches = results.flat();
    res.json([...localMatches, ...worldMatches]);
  } catch (error) {
    res.json(localMatches);
  }
});

app.get('/api/knockouts', (req, res) => res.json(knockouts));
app.get('/api/stats', (req, res) => res.json(playerStats));
app.get('/api/news', (req, res) => res.json(newsList));
app.post('/api/matches', verifyAdmin, (req, res) => {
  const newMatch = { id: "local_" + Date.now(), ...req.body };
  localMatches.unshift(newMatch);
  res.status(201).json(newMatch);
});

app.put('/api/matches/:id', verifyAdmin, (req, res) => {
  const index = localMatches.findIndex(m => m.id === req.params.id);
  if (index !== -1) {
    localMatches[index] = { ...localMatches[index], ...req.body };
    res.json(localMatches[index]);
  } else {
    res.status(404).json({ message: "Match not found" });
  }
});

app.delete('/api/matches/:id', verifyAdmin, (req, res) => {
  localMatches = localMatches.filter(m => m.id !== req.params.id);
  res.json({ message: "Deleted" });
});

app.post('/api/knockouts', verifyAdmin, (req, res) => {
  const item = { id: "k_" + Date.now(), ...req.body };
  knockouts.push(item);
  res.status(201).json(item);
});

app.post('/api/stats', verifyAdmin, (req, res) => {
  const player = { id: "p_" + Date.now(), ...req.body };
  playerStats.push(player);
  res.status(201).json(player);
});

app.post('/api/news', verifyAdmin, (req, res) => {
  const item = { id: "n_" + Date.now(), ...req.body };
  newsList.unshift(item);
  res.status(201).json(item);
});

app.get('/', (req, res) => {
  res.send("LiveScoreCup ESPN Live Server Active!");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
