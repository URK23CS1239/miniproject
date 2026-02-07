const axios = require('axios');
const Flare = require('../models/Flare');

// Fetch NOAA solar flare events (public SWPC JSON)
exports.getNOAAEvents = async (req, res) => {
  try {
    const url = 'https://services.swpc.noaa.gov/json/solar-flare-events.json';
    const r = await axios.get(url);
    res.json(r.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Sync NOAA events to local database (map fields as available)
exports.syncNOAA = async (req, res) => {
  try {
    const url = 'https://services.swpc.noaa.gov/json/solar-flare-events.json';
    const r = await axios.get(url);
    const data = r.data || [];

    let saved = 0;
    let duplicates = 0;

    for (const item of data) {
      // NOAA schema can vary; attempt common fields
      const flrID = item.event_id || item.id || (item.begin_time ? `NOAA-${item.begin_time}` : JSON.stringify(item).slice(0,20));
      const classType = item.classification || item.class || item.class_type || item.importance || 'C?';
      const peakTime = item.peak_time || item.peak || item.begin_time || new Date().toISOString();

      const existing = await Flare.findOne({ flrID });
      if (!existing) {
        await Flare.create({ flrID, classType, peakTime: new Date(peakTime) });
        saved++;
      } else {
        duplicates++;
      }
    }

    res.json({ success: true, saved, duplicates, total: data.length, message: `Synced ${saved} NOAA events` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
