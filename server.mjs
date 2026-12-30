async function fetchRealArticles() {
  const slugs = ["eng.1", "uefa.champions", "esp.1", "ita.1"];
  const reqs = slugs.map(slug =>
    fetch(`${ESPN_BASE}/${slug}/news`, { headers: { "User-Agent": "Mozilla/5.0" } })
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

app.get('/api/stats', (req, res) => {
  res.json([
    { id: "p1", name: "Erling Haaland", team: "Man City", position: "FWD", goals: 19, assists: 4 },
    { id: "p2", name: "Mohamed Salah", team: "Liverpool", position: "FWD", goals: 16, assists: 11 },
    { id: "p3", name: "Harry Kane", team: "Bayern Munich", position: "FWD", goals: 20, assists: 7 },
    { id: "p4", name: "Kylian Mbappe", team: "Real Madrid", position: "FWD", goals: 17, assists: 6 },
    { id: "p5", name: "Bukayo Saka", team: "Arsenal", position: "FWD", goals: 12, assists: 13 },
    { id: "p6", name: "Abubeker Nassir", team: "Ethiopian Coffee", position: "FWD", goals: 11, assists: 5 }
  ]);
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
