const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const flaresRouter = require('./routes/flares');
const nasaRouter = require('./routes/nasa');
const noaaRouter = require('./routes/noaa');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/flares', flaresRouter);
app.use('/api/nasa', nasaRouter);
app.use('/api/noaa', noaaRouter);

// Serve static client files
app.use(express.static(path.join(__dirname, '..', 'client')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
});

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/solarflare';

mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    app.listen(PORT, () => console.log(`Server listening on ${PORT}`));
  })
  .catch(err => {
    console.error('MongoDB connection error', err);
    process.exit(1);
  });
