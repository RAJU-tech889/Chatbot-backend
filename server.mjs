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

// 1. Taphoota Naannoo (Local Matches - Admin irraa to'atamu)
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

// 2. Liigota Addunyaa Shanan (Premier League, UCL, La Liga, Carabao Cup, Serie A)
const WORLD_LEAGUES = [
  { id: "4328", name: "Premier League" },
  { id: "4480", name: "UEFA Champions League" },
  { id: "4335", name: "La Liga" },
  { id: "4570", name: "Carabao Cup" },
  { id: "4332", name: "Serie A" }
];

// 3. Knockout Stage (Home Screen)
let knockouts = [
  { id: "k1", round: "QUARTERS", team1: "Management", score1: 4, team2: "Journalism", score2: 1 },
  { id: "k2", round: "QUARTERS", team1: "COTM", score1: 2, team2: "Civil Eng", score2: 1 },
  { id: "k3", round: "SEMIS", team1: "Management", score1: 3, team2: "Bio Statistics", score2: 0 },
  { id: "k4", round: "FINAL", team1: "Management", score1: 0, team2: "COTM", score2: 2 }
];

// 4. Top Scorers & Assists (Discover Screen)
let playerStats = [
  { id: "p1", rank: 1, name: "Babi", team: "Management", position: "MID", goals: 7, assists: 3 },
  { id: "p2", rank: 2, name: "Yishak B.", team: "Electrical Eng", position: "FWD", goals: 7, assists: 2 }
];

// 5. Latest News (News Screen)
let newsList = [
  {
    id: "n1",
    title: "DDU Super Cup Final!",
    body: "Taphni xumuraa Management fi COTM gidduutti sa'aatii 9:00 irratti ni gaggeeffama.",
    imageUrl: "",
    date: "Har'a"
  }
];

const API_BASE = "https://" + "https://thesportsdb.com" + "/api/v1/json/123";

function formatEvent(event, fallbackLeague) {
  const isFinished = event.strStatus === "Match Finished" || event.intHomeScore !== null;
  return {
    id: "world_" + event.idEvent,
    leagueName: event.strLeague || fallbackLeague,
    isLocal: false,
    homeTeam: event.strHomeTeam || "Home",
    awayTeam: event.strAwayTeam || "Away",
    homeLogo: event.strHomeTeamBadge || "",
    awayLogo: event.strAwayTeamBadge || "",
    homeScore: event.intHomeScore !== null ? parseInt(event.intHomeScore) : 0,
    awayScore: event.intAwayScore !== null ? parseInt(event.intAwayScore) : 0,
    status: isFinished ? "FT" : "UPCOMING",
    timeOrMinute: event.strTime ? event.strTime.substring(0, 5) : (event.dateEvent || "TBD"),
    venue: event.strVenue || "",
    videoUrl: event.strVideo || ""
  };
}

// Endpoint Guutuu: Taphoota Naannoo + Taphoota Addunyaa Shanan (Upcoming & Recent)
app.get('/api/matches', async (req, res) => {
  try {
    const nextRequests = WORLD_LEAGUES.map(lg =>
      fetch(API_BASE + "/eventsnextleague.php?id=" + lg.id)
        .then(r => r.json())
        .then(data => (data && data.events ? data.events.slice(0, 4).map(e => formatEvent(e, lg.name)) : []))
        .catch(() => [])
    );

    const pastRequests = WORLD_LEAGUES.map(lg =>
      fetch(API_BASE + "/eventspastleague.php?id=" + lg.id)
        .then(r => r.json())
        .then(data => (data && data.events ? data.events.slice(0, 3).map(e => formatEvent(e, lg.name)) : []))
        .catch(() => [])
    );

    const [nextResults, pastResults] = await Promise.all([
      Promise.all(nextRequests),
      Promise.all(pastRequests)
    ]);

    const worldMatches = [...nextResults.flat(), ...pastResults.flat()];
    res.json([...localMatches, ...worldMatches]);
  } catch (error) {
    res.json(localMatches);
  }
});
// Endpoints Biroo (Knockout, Stats, News)
app.get('/api/knockouts', (req, res) => res.json(knockouts));
app.get('/api/stats', (req, res) => res.json(playerStats));
app.get('/api/news', (req, res) => res.json(newsList));

// Admin Controls (Protected with SIRAJ2026)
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

// Health Check Endpoint
app.get('/', (req, res) => {
  res.send("LiveScoreCup Backend by Siraj Amin is Running!");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
