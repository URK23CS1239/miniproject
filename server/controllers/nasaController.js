const axios = require('axios');
const Flare = require('../models/Flare');

// Fetch flares from NASA DONKI API
exports.getDonkiFlares = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const api_key = process.env.NASA_API_KEY || 'DEMO_KEY';
    const params = new URLSearchParams({ startDate, endDate, api_key });
    const url = `https://api.nasa.gov/DONKI/FLR?${params.toString()}`;
    const r = await axios.get(url);
    const data = r.data;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Fetch NASA flares and save to database
exports.syncFlares = async (req, res) => {
  try {
    const end = new Date();
    const start = new Date(); 
    start.setDate(end.getDate() - 30); // Last 30 days

    const api_key = process.env.NASA_API_KEY || 'DEMO_KEY';
    const params = new URLSearchParams({
      startDate: start.toISOString().split('T')[0],
      endDate: end.toISOString().split('T')[0],
      api_key
    });
    const url = `https://api.nasa.gov/DONKI/FLR?${params.toString()}`;
    const r = await axios.get(url);
    const data = r.data;

    let saved = 0;
    let duplicates = 0;

    for (const flare of data) {
      const existing = await Flare.findOne({ flrID: flare.flrID });
      if (!existing) {
        await Flare.create({
          flrID: flare.flrID,
          classType: flare.classType,
          peakTime: new Date(flare.peakTime || flare.beginTime)
        });
        saved++;
      } else {
        duplicates++;
      }
    }

    res.json({
      success: true,
      saved,
      duplicates,
      total: data.length,
      message: `Synced ${saved} new flares, ${duplicates} already existed`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Fetch latest solar image from NASA SDO API
exports.getLatestSolarImage = async (req, res) => {
  try {
    const api_key = process.env.NASA_API_KEY || 'DEMO_KEY';
    
    // NASA SDO API endpoint for latest images
    const url = `https://api.nasa.gov/planetary/earth/imagery?lon=0&lat=0&dim=512&api_key=${api_key}`;
    
    // Alternative: Use APOD (Astronomy Picture of the Day) which often has solar images
    // Or use direct SDO link which doesn't require API key
    const sdoUrl = 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg';
    
    const imageData = {
      url: sdoUrl,
      source: 'NASA SDO (Solar Dynamics Observatory)',
      description: 'Latest solar image from NASA SDO in 304 Angstrom wavelength',
      timestamp: new Date().toISOString()
    };
    
    // Verify the image URL is accessible
    try {
      const headResponse = await axios.head(sdoUrl, { timeout: 5000 });
      if (headResponse.status === 200) {
        return res.json(imageData);
      }
    } catch (headErr) {
      // Image URL not available, provide fallback
      console.warn('SDO image URL not accessible, using fallback');
    }
    
    // Fallback: Use APOD API
    const apodUrl = `https://api.nasa.gov/planetary/apod?api_key=${api_key}`;
    const apodResponse = await axios.get(apodUrl, { timeout: 10000 });
    
    if (apodResponse.data && apodResponse.data.url) {
      imageData.url = apodResponse.data.url;
      imageData.source = 'NASA APOD';
      imageData.description = apodResponse.data.explanation || 'NASA Astronomy Picture of the Day';
      imageData.title = apodResponse.data.title;
    }
    
    res.json(imageData);
  } catch (err) {
    // Provide hardcoded fallback image if API fails
    res.json({
      url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg',
      source: 'NASA SDO (Solar Dynamics Observatory)',
      description: 'Latest solar image from NASA SDO - 304 Angstrom wavelength',
      timestamp: new Date().toISOString(),
      fallback: true,
      error: err.message
    });
  }
};

