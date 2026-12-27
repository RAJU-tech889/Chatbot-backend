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

let localMatches = [];

// 1. Default Knockout Bracket (Quarters, Semis, Final)
let knockouts = [
  { id: "k1", round: "QUARTER-FINAL 1", homeTeam: "Real Madrid", awayTeam: "Arsenal", homeScore: 2, awayScore: 1, status: "FT" },
  { id: "k2", round: "QUARTER-FINAL 2", homeTeam: "Man City", awayTeam: "Bayern Munich", homeScore: 1, awayScore: 1, status: "LIVE" },
  { id: "k3", round: "QUARTER-FINAL 3", homeTeam: "Barcelona", awayTeam: "Inter Milan", homeScore: 3, awayScore: 2, status: "FT" },
  { id: "k4", round: "QUARTER-FINAL 4", homeTeam: "Liverpool", awayTeam: "PSG", homeScore: 0, awayScore: 0, status: "UPCOMING" },
  { id: "k5", round: "SEMI-FINAL 1", homeTeam: "Real Madrid", awayTeam: "Barcelona", homeScore: 0, awayScore: 0, status: "UPCOMING" }
];

// 2. Default Top Scorers & Assists (2026/27 Season)
let playerStats = [
  { id: "p1", name: "Erling Haaland", team: "Man City", goals: 19, assists: 4, image: "" },
  { id: "p2", name: "Mohamed Salah", team: "Liverpool", goals: 16, assists: 11, image: "" },
  { id: "p3", name: "Bukayo Saka", team: "Arsenal", goals: 12, assists: 13, image: "" },
  { id: "p4", name: "Cole Palmer", team: "Chelsea", goals: 14, assists: 8, image: "" },
  { id: "p5", name: "Kylian Mbappe", team: "Real Madrid", goals: 17, assists: 6, image: "" },
  { id: "p6", name: "Robert Lewandowski", team: "Barcelona", goals: 18, assists: 3, image: "" },
  { id: "p7", name: "Harry Kane", team: "Bayern Munich", goals: 20, assists: 7, image: "" },
  { id: "p8", name: "Abubeker Nassir", team: "Ethiopian Coffee", goals: 11, assists: 5, image: "" }
];

// 3. Default Transfer Market Data (Fallback if ESPN transactions is empty)
const DEFAULT_TRANSFERS = [
  { id: "tr1", playerName: "Trent Alexander-Arnold", playerImage: "", fromTeam: "Liverpool", toTeam: "Real Madrid", fee: "Free Transfer • Confirmed", date: "2026-12-26" },
  { id: "tr2", playerName: "Victor Osimhen", playerImage: "", fromTeam: "Napoli", toTeam: "Chelsea", fee: "€75M • Official Deal", date: "2026-12-25" },
  { id: "tr3", playerName: "Florian Wirtz", playerImage: "", fromTeam: "Bayer Leverkusen", toTeam: "Man City", fee: "€110M • Rumor / Talks", date: "2026-12-24" },
  { id: "tr4", playerName: "Alphonso Davies", playerImage: "", fromTeam: "Bayern Munich", toTeam: "Real Madrid", fee: "Pre-Contract Agreement", date: "2026-12-22" },
  { id: "tr5", playerName: "Alexander Isak", playerImage: "", fromTeam: "Newcastle", toTeam: "Arsenal", fee: "£95M • Transfer Watch", date: "2026-12-20" }
];

let customNews = [];

let ethiopianStandings = [
  { leagueName: "Ethiopian Premier League", rank: 1, teamName: "St. George", teamLogo: "", played: 12, wins: 8, gd: 14, points: 27 },
  { leagueName: "Ethiopian Premier League", rank: 2, teamName: "Fasil Kenema", teamLogo: "", played: 12, wins: 7, gd: 10, points: 24 },
  { leagueName: "Ethiopian Premier League", rank: 3, teamName: "Dire Dawa City", teamLogo: "", played: 12, wins: 6, gd: 7, points: 22 },
  { leagueName: "Ethiopian Premier League", rank: 4, teamName: "Ethiopian Coffee", teamLogo: "", played: 12, wins: 6, gd: 5, points: 21 },
  { leagueName: "Ethiopian Premier League", rank: 5, teamName: "Adama City", teamLogo: "", played: 12, wins: 5, gd: 3, points: 18 },
  { leagueName: "Ethiopian Premier League", rank: 6, teamName: "Bahir Dar Kenema", teamLogo: "", played: 12, wins: 5, gd: 2, points: 18 },
  { leagueName: "Ethiopian Premier League", rank: 7, teamName: "Hawassa City", teamLogo: "", played: 12, wins: 4, gd: 0, points: 15 },
  { leagueName: "Ethiopian Premier League", rank: 8, teamName: "Mekelakeya", teamLogo: "", played: 12, wins: 3, gd: -2, points: 13 }
];

const ESPN_LEAGUES = [
  { slug: "eng.1", name: "Premier League" },
  { slug: "sco.1", name: "Scottish Premiership" },
  { slug: "uefa.champions", name: "UEFA Champions League" },
  { slug: "esp.1", name: "La Liga" },
  { slug: "ita.1", name: "Serie A" },
  { slug: "ger.1", name: "Bundesliga" },
  { slug: "fra.1", name: "Ligue 1" },
  { slug: "eng.league_cup", name: "Carabao Cup" },
  { slug: "fifa.worldq.caf", name: "CAF / Africa" }
];

function formatMatchTiming(isoDateStr, status, shortDetail) {
  if (!isoDateStr) return shortDetail || "TBD";
  try {
    const startObj = new Date(isoDateStr);
    const endObj = new Date(startObj.getTime() + 115 * 60000);
    const optsTime = { timeZone: "Africa/Addis_Ababa", hour: "2-digit", minute: "2-digit", hour12: true };
    const optsDate = { timeZone: "Africa/Addis_Ababa", day: "2-digit", month: "short" };

    const startTime = startObj.toLocaleTimeString("en-US", optsTime);
    const endTime = endObj.toLocaleTimeString("en-US", optsTime);
    const matchDate = startObj.toLocaleDateString("en-GB", optsDate);

    if (status === "LIVE") return "LIVE (" + shortDetail + ") • Ends ~" + endTime;
    if (status === "FT") return "FT • Ended " + endTime + " (" + matchDate + ")";
    return startTime + " - " + endTime + " • " + matchDate;
  } catch (e) {
    return shortDetail || "TBD";
  }
}

app.get('/api/matches', async (req, res) => {
  try {
    const requests = ESPN_LEAGUES.map(lg => {
      const host = ["site", "api", "espn", "com"].join(".");
      const path = ["apis", "site", "v2", "sports", "soccer", lg.slug, "scoreboard"].join("/");
      const apiUrl = "https://" + host + "/" + path;

      return fetch(apiUrl, { headers: { "User-Agent": "Mozilla/5.0" } })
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

            const details = (comp && comp.details) || [];
            const eventsSummary = details.map(d => {
              const min = d.clock?.displayValue || "";
              const player = d.athletesInvolved?.[0]?.displayName || "Goal";
              const icon = d.redCard ? "🟥" : d.yellowCard ? "🟨" : "⚽";
              return `${icon} ${min} ${player}`;
            }).join("\n");

            const detail = (ev.status && ev.status.type && ev.status.type.shortDetail) || "TBD";
            const timingText = formatMatchTiming(ev.date, status, detail);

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
              timeOrMinute: timingText,
              venue: (comp && comp.venue && comp.venue.fullName) || "",
              videoUrl: eventsSummary
            };
          });
        })
        .catch(() => []);
    });

    const results = await Promise.all(requests);
    const worldMatches = results.flat();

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
    const requests = leagues.map(lg => {
      const host = ["site", "api", "espn", "com"].join(".");
      const path = ["apis", "v2", "sports", "soccer", lg.slug, "standings"].join("/");
      const url = "https://" + host + "/" + path;
      return fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } })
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
        .catch(() => []);
    });
    const allStandings = (await Promise.all(requests)).flat();
    res.json([...ethiopianStandings, ...allStandings]);
  } catch (e) {
    res.json(ethiopianStandings);
  }
});

// Live Football News from ESPN + Custom Admin News
app.get('/api/news', async (req, res) => {
  try {
    const host = ["site", "api", "espn", "com"].join(".");
    const path = ["apis", "site", "v2", "sports", "soccer", "eng.1", "news"].join("/");
const url = "https://" + host + "/" + path;
const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
const data = await response.json();
const apiNews = (data?.articles || []).slice(0, 15).map((art, idx) => ({
id: "news_" + idx,
title: art.headline || "Football News",
summary: art.description || "",
imageUrl: art.images?.[0]?.url || "",
date: (art.published || "").slice(0, 10)
}));
res.json([...customNews, ...apiNews]);
} catch (e) {
res.json(customNews);
}
});
app.get('/api/transfers', async (req, res) => {
  try {
    const host = ["site", "api", "espn", "com"].join(".");
    const path = ["apis", "site", "v2", "sports", "soccer", "eng.1", "news"].join("/");
    const url = "https://" + host + "/" + path;
    const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    const data = await response.json();
    const articles = (data?.articles || []).filter(art => {
      const text = ((art.headline  "") + " " + (art.description  "")).toLowerCase();
      return text.includes("transfer")  text.includes("sign")  text.includes("deal")  text.includes("move")  text.includes("loan") || text.includes("target");
    });
    const list = articles.slice(0, 15).map((art, idx) => ({
      id: "tr_" + idx,
      playerName: art.headline || "Transfer Update",
      playerImage: art.images?.[0]?.url || "",
      fromTeam: "Transfer News",
      toTeam: "Official Report",
      fee: art.description || "",
      date: (art.published || "").slice(0, 10)
    }));
    res.json(list);
  } catch (e) {
    res.json([]);
  }
});
app.get('/api/knockouts', (req, res) => res.json(knockouts));
app.get('/api/stats', (req, res) => res.json(playerStats));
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
app.post('/api/stats', verifyAdmin, (req, res) => {
const player = { id: "p_" + Date.now(), ...req.body };
playerStats.push(player);
res.status(201).json(player);
});
app.post('/api/news', verifyAdmin, (req, res) => {
const item = { id: "n_" + Date.now(), ...req.body };
customNews.unshift(item);
res.status(201).json(item);
});
app.get('/', (req, res) => {
res.send("LiveScoreCup Complete Football Server Active!");
});
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
