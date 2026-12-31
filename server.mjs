import express from 'express';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json());

let localMatches = [];
let customNews = [];

app.get('/', (req, res) => {
  res.send("LiveScoreCup Server Active!");
});

app.get('/api/matches', (req, res) => {
  res.json(localMatches);
});

app.post('/api/matches', (req, res) => {
  const m = { id: "local_" + Date.now(), isLocal: true, ...req.body };
  localMatches.unshift(m);
  res.status(201).json(m);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
