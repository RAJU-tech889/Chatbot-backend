import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json());

const ADMIN_SECRET = process.env.ADMIN_SECRET || "SIRAJ2026";
const verifyAdmin = (req, res, next) => req.headers['x-admin-key'] === ADMIN_SECRET ? next() : res.status(403).json({ message: "Forbidden" });

let localMatches = [];
let customNews = [];
let knockouts = [
  { id: "k1", round: "QUARTERS", team1: "Real Madrid", team2: "Arsenal", score1: 2, score2: 1 },
  { id: "k2", round: "QUARTERS", team1: "Man City", team2: "Bayern Munich", score1: 1, score2: 1 },
  { id: "k3", round: "QUARTERS", team1: "Barcelona", team2: "Inter Milan", score1: 3, score2: 2 },
  { id: "k4", round: "QUARTERS", team1: "Liverpool", team2: "PSG", score1: 2, score2: 0 },
  { id: "k5", round: "SEMIS", team1: "Real Madrid", team2: "Barcelona", score1: 1, score2: 1 },
  { id: "k6", round: "SEMIS", team1: "Man City", team2: "Liverpool", score1: 0, score2: 0 },
  { id: "k7", round: "FINAL", team1: "TBD", team2: "TBD", score1: 0, score2: 0 }
];

let ethiopianStandings = [
  { leagueName: "Ethiopian Premier League", rank: 1, teamName: "St. George", teamLogo: "", played: 12, wins: 8, gd: 14, points: 27 },
  { leagueName: "Ethiopian Premier League", rank: 2, teamName: "Fasil Kenema", teamLogo: "", played: 12, wins: 7, gd: 10, points: 24 },
  { leagueName: "Ethiopian Premier League", rank: 3, teamName: "Dire Dawa City", teamLogo: "", played: 12, wins: 6, gd: 7, points: 22 },
  { leagueName: "Ethiopian Premier League", rank: 4, teamName: "Ethiopian Coffee", teamLogo: "", played: 12, wins: 6, gd: 5, points: 21 },
  { leagueName: "Ethiopian Premier League", rank: 5, teamName: "Adama City", teamLogo: "", played: 12, wins: 5, gd: 3, points: 18 }
];

const LEAGUES = [
  { slug: "eng.1", name: "Premier League" },
  { slug: "uefa.champions", name: "UEFA Champions League" },
  { slug: "esp.1", name: "La Liga" },
  { slug: "ita.1", name: "Serie A" },
  { slug: "ger.1", name: "Bundesliga" },
  { slug: "fra.1", name: "Ligue 1" },
  { slug: "fifa.worldq.caf", name: "CAF / Africa" }
];

const espnSite = (p) => `https://espn.com{p}`;
const espnV2 = (p) => `https://espn.com{p}`;

function getRange() {
  const now = Date.now();
  const fmt = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, "");
  return `${fmt(now - 5 * 86400000)}-${fmt(now + 7 * 86400000)}`;
}

function fmtTime(iso, status, detail) {
  if (!iso) return detail || "TBD";
  try {
    const d = new Date(iso);
    const tm = d.toLocaleTimeString("en-US", { timeZone: "Africa/Addis_Ababa", hour: "2-digit", minute: "2-digit", hour12: true });
    const dt = d.toLocaleDateString("en-GB", { timeZone: "Africa/Addis_Ababa", day: "2-digit", month: "short" });
    return status === "LIVE" ? `LIVE (${detail})` : status === "FT" ? `FT • ${dt}` : `${tm} EAT • ${dt}`;
  } catch { return detail || "TBD"; }
}

app.get('/api/matches', async (req, res) => {
  const range = getRange();
  const reqs = LEAGUES.map(lg =>
    fetch(espnSite(`${lg.slug}/scoreboard?dates=${range}`), { headers: { "User-Agent": "Mozilla/5.0" } })
      .then(r => r.json())
      .then(d => (d?.events || []).slice(0, 10).map(ev => {
        const comp = ev.competitions?.[0];
        const home = comp?.competitors?.find(c => c.homeAway === "home");
        const away = comp?.competitors?.find(c => c.homeAway === "away");
        const st = ev.status?.type?.state;
        const status = st === "in" ? "LIVE" : st === "post" ? "FT" : "UPCOMING";
        const events = (comp?.details || []).map(x => `${x.redCard ? "🟥" : x.yellowCard ? "🟨" : "⚽"} ${x.clock?.displayValue || ""} ${x.athletesInvolved?.[0]?.displayName || ""}`).join("\n");
        return {
          id: `${lg.slug}_${ev.id}`, leagueName: lg.name, isLocal: false,
          homeTeam: home?.team?.shortDisplayName || "Home", awayTeam: away?.team?.shortDisplayName || "Away",
          homeLogo: home?.team?.logo || "", awayLogo: away?.team?.logo || "",
          homeScore: parseInt(home?.score || "0"), awayScore: parseInt(away?.score || "0"),
          status, timeOrMinute: fmtTime(ev.date, status, ev.status?.type?.shortDetail),
          venue: comp?.venue?.fullName || "", videoUrl: events
        };
      })).catch(() => [])
  );
  const world = (await Promise.all(reqs)).flat();
  const order = { LIVE: 0, UPCOMING: 1, FT: 2 };
  world.sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3));
  res.json([...localMatches, ...world]);
});

app.get('/api/standings', async (req, res) => {
  const reqs = LEAGUES.slice(0, 5).map(lg =>
    fetch(espnV2(`${lg.slug}/standings`), { headers: { "User-Agent": "Mozilla/5.0" } })
      .then(r => r.json())
      .then(d => (d?.children?.[0]?.standings?.entries || []).map((it, idx) => {
        const stat = n => Math.round(it.stats?.find(s => s.name === n)?.value ?? 0);
        return {
          leagueName: lg.name, rank: idx + 1,
          teamName: it.team?.shortDisplayName || it.team?.name || "Team",
          teamLogo: it.team?.logos?.[0]?.href || "",
          played: stat("gamesPlayed"), wins: stat("wins"), gd: stat("pointDifferential"), points: stat("points")
        };
      })).catch(() => [])
  );
  res.json([...ethiopianStandings, ...(await Promise.all(reqs)).flat()]);
});

async function getArticles() {
  const reqs = ["eng.1", "uefa.champions", "esp.1"].map(s =>
    fetch(espnSite(`${s}/news`), { headers: { "User-Agent": "Mozilla/5.0" } }).then(r => r.json()).then(d => d?.articles || []).catch(() => [])
  );
  return (await Promise.all(reqs)).flat();
}

app.get('/api/news', async (req, res) => {
  const arts = await getArticles();
  const seen = new Set();
  const list = [];
  for (const a of arts) {
    if (!a.headline || seen.has(a.headline)) continue;
    seen.add(a.headline);
    list.push({ id: "n_" + list.length, title: a.headline, body: a.description || a.headline, imageUrl: a.images?.[0]?.url || "", date: (a.published || "").slice(0, 10) });
  }
  res.json([...customNews, ...list.slice(0, 20)]);
});

app.get('/api/transfers', async (req, res) => {
  const arts = await getArticles();
  const list = arts.filter(a => /transfer|rumor|rumour|signing|loan|bid/i.test((a.headline || "") + (a.description || ""))).slice(0, 15).map((a, i) => ({
    id: "t_" + i, playerName: a.headline, playerImage: a.images?.[0]?.url || "", fromTeam: "Transfer Market", toTeam: "Official Report", fee: a.description || "", date: (a.published || "").slice(0, 10)
  }));
  res.json(list);
});

app.get('/api/stats', (req, res) => res.json([
  { id: "p1", name: "Erling Haaland", team: "Man City", position: "FWD", goals: 19, assists: 4 },
  { id: "p2", name: "Mohamed Salah", team: "Liverpool", position: "FWD", goals: 16, assists: 11 },
  { id: "p3", name: "Harry Kane", team: "Bayern Munich", position: "FWD", goals: 20, assists: 7 },
  { id: "p4", name: "Kylian Mbappe", team: "Real Madrid", position: "FWD", goals: 17, assists: 6 },
  { id: "p5", name: "Bukayo Saka", team: "Arsenal", position: "FWD", goals: 12, assists: 13 },
  { id: "p6", name: "Abubeker Nassir", team: "Ethiopian Coffee", position: "FWD", goals: 11, assists: 5 }
]));

app.get('/api/knockouts', (req, res) => res.json(knockouts));
app.post('/api/matches', verifyAdmin, (req, res) => { const m = { id: "local_" + Date.now(), isLocal: true, ...req.body }; localMatches.unshift(m); res.status(201).json(m); });
app.put('/api/matches/:id', verifyAdmin, (req, res) => { const i = localMatches.findIndex(m => m.id === req.params.id); if (i !== -1) { localMatches[i] = { ...localMatches[i], ...req.body }; res.json(localMatches[i]); } else res.status(404).json({ message: "Not found" }); });
app.delete('/api/matches/:id', verifyAdmin, (req, res) => { localMatches = localMatches.filter(m => m.id !== req.params.id); res.json({ message: "Deleted" }); });
app.post('/api/knockouts', verifyAdmin, (req, res) => { const k = { id: "k_" + Date.now(), ...req.body }; knockouts.push(k); res.status(201).json(k); });
app.post('/api/news', verifyAdmin, (req, res) => { const n = { id: "n_" + Date.now(), ...req.body }; customNews.unshift(n); res.status(201).json(n); });
app.get('/', (req, res) => res.send("LiveScoreCup Official Server Active!"));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
