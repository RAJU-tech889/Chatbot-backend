import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json());

const ADMIN_SECRET = process.env.ADMIN_SECRET || "SIRAJ2026";

function verifyAdmin(req, res, next) {
  if (req.headers['x-admin-key'] !== ADMIN_SECRET) {
    return res.status(403).json({ message: "Invalid Admin Key" });
  }
  next();
}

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

const ESPN_LEAGUES = [
  { slug: "eng.1", name: "Premier League" },
  { slug: "uefa.champions", name: "UEFA Champions League" },
  { slug: "esp.1", name: "La Liga" },
  { slug: "ita.1", name: "Serie A" },
  { slug: "ger.1", name: "Bundesliga" },
  { slug: "fra.1", name: "Ligue 1" },
  { slug: "fifa.worldq.caf", name: "CAF / Africa" }
];

function getWeekDateRange() {
  const now = new Date();
  const past = new Date(now.getTime() - 4 * 86400000);
  const future = new Date(now.getTime() + 7 * 86400000);
  const fmt = d => d.toISOString().slice(0, 10).replace(/-/g, "");
  return `${fmt(past)}-${fmt(future)}`;
}

function espnApi(endpoint) {
  const host = ["site", "api", "espn", "com"].join(".");
  const base = ["apis", "site", "v2", "sports", "soccer"].join("/");
  return `https://${host}/${base}/${endpoint}`;
}

function formatMatchTiming(isoDateStr, status, shortDetail) {
  if (!isoDateStr) return shortDetail || "TBD";
  try {
    const startObj = new Date(isoDateStr);
    const optsTime = { timeZone: "Africa/Addis_Ababa", hour: "2-digit", minute: "2-digit", hour12: true };
    const optsDate = { timeZone: "Africa/Addis_Ababa", day: "2-digit", month: "short" };
    const startTime = startObj.toLocaleTimeString("en-US", optsTime);
    const matchDate = startObj.toLocaleDateString("en-GB", optsDate);
    if (status === "LIVE") return "LIVE (" + shortDetail + ")";
    if (status === "FT") return "FT • " + matchDate;
    return startTime + " EAT • " + matchDate;
  } catch (e) {
    return shortDetail || "TBD";
  }
}

app.get('/api/matches', async (req, res) => {
  const range = getWeekDateRange();
  try {
    const requests = ESPN_LEAGUES.map(lg =>
      fetch(espnApi(`${lg.slug}/scoreboard?dates=${range}`), { headers: { "User-Agent": "Mozilla/5.0" } })
        .then(r => r.json())
        .then(data => {
          if (!data || !Array.isArray(data.events)) return [];
          return data.events.slice(0, 10).map(ev => {
            const comp = ev.competitions?.[0];
            const home = comp?.competitors?.find(c => c.homeAway === "home");
            const away = comp?.competitors?.find(c => c.homeAway === "away");
            const state = ev.status?.type?.state;
            let status = "UPCOMING";
            if (state === "in") status = "LIVE";
            else if (state === "post") status = "FT";

            const eventsSummary = (comp?.details || []).map(d => {
              const min = d.clock?.displayValue || "";
              const player = d.athletesInvolved?.[0]?.displayName || "Event";
              const icon = d.redCard ? "🟥" : d.yellowCard ? "🟨" : "⚽";
              return `${icon} ${min} ${player}`;
            }).join("\n");

            const detail = ev.status?.type?.shortDetail || "TBD";
            return {
              id: `${lg.slug}_${ev.id}`,
              leagueName: lg.name,
              isLocal: false,
              homeTeam: home?.team?.shortDisplayName || "Home",
              awayTeam: away?.team?.shortDisplayName || "Away",
              homeLogo: home?.team?.logo || "",
              awayLogo: away?.team?.logo || "",
              homeScore: home?.score ? parseInt(home.score) : 0,
              awayScore: away?.score ? parseInt(away.score) : 0,
              status,
              timeOrMinute: formatMatchTiming(ev.date, status, detail),
              venue: comp?.venue?.fullName || "",
              videoUrl: eventsSummary
            };
          });
        })
        .catch(() => [])
    );

    const worldMatches = (await Promise.all(requests)).flat();
    worldMatches.sort((a, b) => {
      const order = { "LIVE": 0, "UPCOMING": 1, "FT": 2 };
      return (order[a.status] ?? 3) - (order[b.status] ?? 3);
    });
    res.json([...localMatches, ...worldMatches]);
  } catch (error) {
    res.json(localMatches);
  }
});

app.get('/api/standings', async (req, res) => {
  const leagues = [
    { slug: "eng.1", name: "Premier League" },
    { slug: "esp.1", name: "La Liga" },
    { slug: "ita.1", name: "Serie A" },
    { slug: "ger.1", name: "Bundesliga" },
    { slug: "fra.1", name: "Ligue 1" }
  ];
  try {
    const requests = leagues.map(lg =>
      fetch(espnApi(`${lg.slug}/standings`), { headers: { "User-Agent": "Mozilla/5.0" } })
        .then(r => r.json())
        .then(data => {
          const entries = data?.children?.[0]?.standings?.entries || [];
          return entries.map((item, idx) => {
            const getStat = name => item.stats?.find(s => s.name === name)?.value ?? 0;
            return {
              leagueName: lg.name,
              rank: idx + 1,
              teamName: item.team?.shortDisplayName || item.team?.name || "Team",
              teamLogo: item.team?.logos?.[0]?.href || "",
              played: Math.round(getStat("gamesPlayed")),
              wins: Math.round(getStat("wins")),
              gd: Math.round(getStat("pointDifferential")),
              points: Math.round(getStat("points"))
            };
          });
        })
        .catch(() => [])
    );
    res.json([...ethiopianStandings, ...(await Promise.all(requests)).flat()]);
  } catch (e) {
    res.json(ethiopianStandings);
  }
});

async function fetchRealArticles() {
  const slugs = ["eng.1", "uefa.champions", "esp.1", "ita.1"];
  const reqs = slugs.map(slug =>
    fetch(espnApi(`${slug}/news`), { headers: { "User-Agent": "Mozilla/5.0" } })
      .then(r => r.json())
      .then(d => d?.articles || [])
      .catch(() => [])
  );
  return (await Promise.all(reqs)).flat();
}

app.get('/api/news', async (req, res) => {
  try {
    const articles = await fetchRealArticles();
    const seen = new Set();
    const apiNews = [];
    for (const art of articles) {
      if (!art.headline || seen.has(art.headline)) continue;
      seen.add(art.headline);
      apiNews.push({
        id: "news_" + apiNews.length,
        title: art.headline,
        body: art.description || art.headline,
        imageUrl: art.images?.[0]?.url || "",
        date: (art.published || "").slice(0, 10)
      });
    }
    res.json([...customNews, ...apiNews.slice(0, 25)]);
  } catch (e) {
    res.json(customNews);
  }
});

app.get('/api/transfers', async (req, res) => {
  try {
    const articles = await fetchRealArticles();
    const seen = new Set();
    const list = [];
    for (const art of articles) {
      if (!art.headline || seen.has(art.headline)) continue;
      const text = (art.headline + " " + (art.description || "")).toLowerCase();
      if (text.includes("transfer") || text.includes("rumor") || text.includes("rumour") || text.includes("signing") || text.includes("loan") || text.includes("bid")) {
        seen.add(art.headline);
        list.push({
          id: "tr_" + list.length,
          playerName: art.headline,
          playerImage: art.images?.[0]?.url || "",
          fromTeam: "Transfer Report",
          toTeam: "Official News",
          fee: art.description || "",
          date: (art.published || "").slice(0, 10)
        });
      }
    }
    res.json(list.slice(0, 15));
  } catch (e) {
    res.json([]);
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const response = await fetch(espnApi("eng.1/leaders"), { headers: { "User-Agent": "Mozilla/5.0" } });
    const data = await response.json();
    const categories = data?.leaders || [];
    const goalsCat = categories.find(c => c.name === "goals")?.leaders || [];
    const assistsCat = categories.find(c => c.name === "assists")?.leaders || [];

    const playerMap = new Map();
    goalsCat.forEach((item, idx) => {
      const name = item.athlete?.displayName || "Player";
      playerMap.set(name, {
        id: "g_" + idx,
        name,
        team: item.team?.shortDisplayName || "Premier League",
        position: item.athlete?.position?.abbreviation || "FWD",
        goals: Math.round(item.value || 0),
        assists: 0
      });
    });

    assistsCat.forEach((item, idx) => {
      const name = item.athlete?.displayName || "Player";
      if (playerMap.has(name)) {
        playerMap.get(name).assists = Math.round(item.value || 0);
      } else {
        playerMap.set(name, {
          id: "a_" + idx,
          name,
team: item.team?.shortDisplayName || "Premier League",
position: item.athlete?.position?.abbreviation || "MID",
goals: 0,
assists: Math.round(item.value || 0)
});
}
});
const list = Array.from(playerMap.values());
if (list.length > 0) return res.json(list);
throw new Error("Empty");
} catch (e) {
res.json([
{ id: "p1", name: "Erling Haaland", team: "Man City", position: "FWD", goals: 19, assists: 4 },
{ id: "p2", name: "Mohamed Salah", team: "Liverpool", position: "FWD", goals: 16, assists: 11 },
{ id: "p3", name: "Bukayo Saka", team: "Arsenal", position: "FWD", goals: 12, assists: 13 }
]);
}
});
app.get('/api/knockouts', (req, res) => res.json(knockouts));
app.post('/api/matches', verifyAdmin, (req, res) => {
const newMatch = { id: "local_" + Date.now(), isLocal: true, ...req.body };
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
app.post('/api/news', verifyAdmin, (req, res) => {
const item = { id: "n_" + Date.now(), ...req.body };
customNews.unshift(item);
res.status(201).json(item);
});
app.get('/', (req, res) => res.send("LiveScoreCup Official Real-Time Server Active!"));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
