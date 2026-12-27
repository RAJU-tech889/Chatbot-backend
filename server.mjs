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

function getDateString(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().split('T')[0];
}

function formatEvent(event) {
  const hasScore = event.intHomeScore !== null && event.intHomeScore !== "";
  const isLive = event.strStatus && (event.strStatus.includes("H") || event.strStatus === "LIVE" || event.strStatus === "HT");
  let status = "UPCOMING";
  if (isLive) status = "LIVE";
  else if (event.strStatus === "Match Finished" || hasScore) status = "FT";

  return {
    id: "world_" + event.idEvent,
    leagueName: event.strLeague || "World Football",
    isLocal: false,
    homeTeam: event.strHomeTeam || "Home",
    awayTeam: event.strAwayTeam || "Away",
    homeLogo: event.strHomeTeamBadge || "",
    awayLogo: event.strAwayTeamBadge || "",
    homeScore: hasScore ? parseInt(event.intHomeScore) : 0,
    awayScore: hasScore ? parseInt(event.intAwayScore) : 0,
    status: status,
    timeOrMinute: isLive ? (event.strProgress || "LIVE") : (event.strTime ? event.strTime.substring(0, 5) : (event.dateEvent || "TBD")),
    venue: event.strVenue || "",
    videoUrl: event.strVideo || ""
  };
}

app.get('/api/matches', async (req, res) => {
  try {
    const today = getDateString(0);
    const tomorrow = getDateString(1);
    const leagueIds = ["4328", "4480", "4335", "4570", "4332"];

    const urls = [
      "https://thesportsdb.com" + today + "&s=Soccer",
      "https://thesportsdb.com" + tomorrow + "&s=Soccer",
      ...leagueIds.map(id => "https://thesportsdb.com" + id)
    ];

    const responses = await Promise.all(
      urls.map(u => fetch(u).then(r => r.json()).catch(() => ({ events: [] })))
    );

    const seenIds = new Set();
    let worldMatches = [];

    responses.forEach(data => {
      if (data && Array.isArray(data.events)) {
        data.events.slice(0, 8).forEach(ev => {
          if (ev.idEvent && !seenIds.has(ev.idEvent)) {
            seenIds.add(ev.idEvent);
            worldMatches.push(formatEvent(ev));
          }
        });
      }
    });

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
  res.send("LiveScoreCup Server Active!");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
