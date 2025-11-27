require('dotenv').config();
const express = require('express');
const multer = require('multer');
const { Pool } = require('pg');
const uuid = require('uuid');
const fs = require('fs');
const app = express();

const pool = new Pool({
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
});

app.use(express.json());

const authenticate = async (req, res, next) => {
  const apiKey = req.header('x-api-key');
  const result = await pool.query('SELECT * FROM users WHERE api_key = $1', [apiKey]);
  if (result.rows.length === 0) return res.status(401).json({ error: 'Invalid API key' });
  req.user = result.rows[0];
  next();
};

const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (_, file, cb) => cb(null, uuid.v4() + '-' + file.originalname),
});
const upload = multer({ storage });

app.post('/register', async (req, res) => {
  const { name } = req.body;
  const apiKey = uuid.v4();
  const userId = uuid.v4();
  await pool.query('INSERT INTO users (id, name, api_key) VALUES ($1, $2, $3)', [userId, name, apiKey]);
  res.json({ apiKey });
});

app.post('/upload', authenticate, upload.single('photo'), async (req, res) => {
  const file = req.file;
  const photoId = uuid.v4();
  const url = `http://yourdomain.com/uploads/${file.filename}`;
  await pool.query(
    'INSERT INTO photos (id, user_id, filename, url) VALUES ($1, $2, $3, $4)',
    [photoId, req.user.id, file.filename, url]
  );
  res.json({ url });
});

app.delete('/delete', authenticate, async (req, res) => {
  const { url } = req.body;
  const result = await pool.query(
    'DELETE FROM photos WHERE url = $1 AND user_id = $2 RETURNING filename',
    [url, req.user.id]
  );
  if (result.rowCount === 0) return res.status(404).json({ error: 'Photo not found or not owned by you' });
  fs.unlinkSync(`uploads/${result.rows[0].filename}`);
  res.json({ message: 'Photo deleted' });
});

app.listen(process.env.PORT, () => {
  console.log(`Server running on port ${process.env.PORT}`);
});
