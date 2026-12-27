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
let streamOverrides = {};
let tvChannels = [];
let knockouts = [];
let playerStats = [];
let newsList = [];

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

    if (status === "LIVE") {
      return "LIVE (" + shortDetail + ") • Ends ~" + endTime;
    } else if (status === "FT") {
      return "FT • Ended " + endTime + " (" + matchDate + ")";
    } else {
      return startTime + " - " + endTime + " • " + matchDate;
    }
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

            const matchId = "world_" + ev.id;
            const detail = (ev.status && ev.status.type && ev.status.type.shortDetail) || "TBD";
            const timingText = formatMatchTiming(ev.date, status, detail);

            return {
              id: matchId,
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
              videoUrl: streamOverrides[matchId] || ""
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

app.get('/api/channels', (req, res) => res.json(tvChannels));

app.post('/api/channels', verifyAdmin, (req, res) => {
  const ch = { id: "ch_" + Date.now(), ...req.body };
  tvChannels.push(ch);
  res.status(201).json(ch);
});

app.delete('/api/channels/:id', verifyAdmin, (req, res) => {
  tvChannels = tvChannels.filter(c => c.id !== req.params.id);
  res.json({ message: "Channel deleted" });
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
    res.json(allStandings);
  } catch (e) {
    res.json([]);
  }
});

app.get('/api/knockouts', (req, res) => res.json(knockouts));
app.get('/api/stats', (req, res) => res.json(playerStats));
app.get('/api/news', (req, res) => res.json(newsList));
app.get('/api/transfers', async (req, res) => {
  try {
    const host = ["site", "api", "espn", "com"].join(".");
    const path = ["apis", "site", "v2", "sports", "soccer", "eng.1", "transactions"].join("/");
    const url = "https://" + host + "/" + path;
    const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    const data = await response.json();
    const list = (data?.transactions || []).slice(0, 25).map((t, idx) => ({
      id: "tr_" + idx,
      playerName: t.athlete?.displayName || "Player",
      playerImage: t.athlete?.headshot?.href || "",
      fromTeam: t.from?.displayName || "Previous Club",
      toTeam: t.to?.displayName || "New Club",
      fee: t.description || "Transfer Confirmed",
      date: (t.date || "").slice(0, 10)
    }));
    res.json(list);
  } catch (e) {
    res.json([]);
  }
});


app.post('/api/matches', verifyAdmin, (req, res) => {
  const newMatch = { id: "local_" + Date.now(), isLocal: true, ...req.body };
  localMatches.unshift(newMatch);
  res.status(201).json(newMatch);
});

app.put('/api/matches/:id', verifyAdmin, (req, res) => {
  const matchId = req.params.id;
  if (matchId.startsWith("world_")) {
    streamOverrides[matchId] = req.body.videoUrl || "";
    return res.json({ id: matchId, videoUrl: streamOverrides[matchId] });
  }
  const index = localMatches.findIndex(m => m.id === matchId);
  if (index !== -1) {
    localMatches[index] = { ...localMatches[index], ...req.body };
    res.json(localMatches[index]);
  } else {
    res.status(404).json({ message: "Match not found" });
  }
});

app.delete('/api/matches/:id', verifyAdmin, (req, res) => {
  const matchId = req.params.id;
  if (matchId.startsWith("world_")) {
    delete streamOverrides[matchId];
    return res.json({ message: "Stream removed" });
  }
  localMatches = localMatches.filter(m => m.id !== matchId);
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
  res.send("LiveScoreCup Live Stream & Score Server Active!");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
