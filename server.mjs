import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json());

// Iccitii Admin (Render Environment Variables keessatti ADMIN_SECRET kaa'uu dandeessa)
const ADMIN_SECRET = process.env.ADMIN_SECRET || "SIRAJ2026";

// Middleware: Admin qofti akka jijjiiru to'achuuf
function verifyAdmin(req, res, next) {
  const key = req.headers['x-admin-key'];
  if (key !== ADMIN_SECRET) {
    return res.status(403).json({ message: "Hayyama hin qabdu! (Invalid Admin Key)" });
  }
  next();
}

// 1. Daataa Tapha Naannoo (Local Games)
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
    status: "FT",
    timeOrMinute: "FT",
    venue: "DDU Main Pitch"
  }
];

// 2. Liigota Addunyaa (Ati dabaluu fi haquu dandeessa)
let worldLeagueIds = ["4328", "4335", "4332", "4480", "4429"];

// 3. Knockouts & Stats
let knockouts = [];
let playerStats = [];

// --- PUBLIC ENDPOINTS (Namni hunduu ilaaluu danda'a) ---
app.get('/api/matches', async (req, res) => {
  try {
    const requests = worldLeagueIds.map(id =>
      fetch(https://thesportsdb.com{id})
        .then(r => r.json())
        .catch(() => ({ events: [] }))
    );

    const results = await Promise.all(requests);
    let worldMatches = [];

    results.forEach(data => {
      if (data && data.events) {
        const formatted = data.events.slice(0, 6).map(event => ({
          id: "world_" + event.idEvent,
          leagueName: event.strLeague || "World Football",
          isLocal: false,
          homeTeam: event.strHomeTeam,
          awayTeam: event.strAwayTeam,
          homeLogo: event.strHomeTeamBadge || "",
          awayLogo: event.strAwayTeamBadge || "",
          homeScore: event.intHomeScore ? parseInt(event.intHomeScore) : 0,
          awayScore: event.intAwayScore ? parseInt(event.intAwayScore) : 0,
          status: event.strStatus === "Match Finished" ? "FT" : "UPCOMING",
          timeOrMinute: event.strTime ? event.strTime.substring(0, 5) : "TBD",
          venue: event.strVenue || ""
        }));
        worldMatches = [...worldMatches, ...formatted];
      }
    });

    res.json([...localMatches, ...worldMatches]);
  } catch (error) {
    res.json(localMatches);
  }
});

app.get('/api/knockouts', (req, res) => res.json(knockouts));
app.get('/api/stats', (req, res) => res.json(playerStats));

// --- ADMIN ENDPOINTS (Admin Key qofti kan to'atu) ---

// Tapha haaraa dabaluu
app.post('/api/matches', verifyAdmin, (req, res) => {
  const newMatch = { id: "local_" + Date.now(), ...req.body };
  localMatches.unshift(newMatch);
  res.status(201).json(newMatch);
});

// Goolii fi daqiiqaa taphaa jijjiiruu (Live Update)
app.put('/api/matches/:id', verifyAdmin, (req, res) => {
  const index = localMatches.findIndex(m => m.id === req.params.id);
  if (index !== -1) {
    localMatches[index] = { ...localMatches[index], ...req.body };
    res.json(localMatches[index]);
  } else {
    res.status(404).json({ message: "Taphni hin argamne" });
  }
});

// Tapha haquu (Delete)
app.delete('/api/matches/:id', verifyAdmin, (req, res) => {
  localMatches = localMatches.filter(m => m.id !== req.params.id);
  res.json({ message: "Haqameera" });
});

// Liigii addunyaa haaraa ID isaatiin dabaluu
app.post('/api/leagues', verifyAdmin, (req, res) => {
  const { leagueId } = req.body;
  if (leagueId && !worldLeagueIds.includes(leagueId)) {
    worldLeagueIds.push(leagueId);
  }
  res.json({ worldLeagueIds });
});

// Knockout dabaluu & haquu
app.post('/api/knockouts', verifyAdmin, (req, res) => {
  const item = { id: "k_" + Date.now(), ...req.body };
  knockouts.push(item);
  res.status(201).json(item);
});

app.delete('/api/knockouts/:id', verifyAdmin, (req, res) => {
  knockouts = knockouts.filter(k => k.id !== req.params.id);
  res.json({ message: "Haqameera" });
});
// Stats dabaluu & haquu
app.post('/api/stats', verifyAdmin, (req, res) => {
  const player = { id: "p_" + Date.now(), ...req.body };
  playerStats.push(player);
  res.status(201).json(player);
});

app.delete('/api/stats/:id', verifyAdmin, (req, res) => {
  playerStats = playerStats.filter(p => p.id !== req.params.id);
  res.json({ message: "Haqameera" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(Server running on port ${PORT}));
