const Flare = require('../models/Flare');

// Get all flares with pagination and filters
exports.getFlares = async (req, res) => {
  try {
    const { page = 1, limit = 10, classType = null } = req.query;
    const skip = (page - 1) * limit;
    let filter = {};
    
    if (classType && classType !== 'ALL') {
      filter.classType = new RegExp(`^${classType}`, 'i');
    }

    const total = await Flare.countDocuments(filter);
    const flares = await Flare.find(filter)
      .sort({ peakTime: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    res.json({
      data: flares,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get flares by class
exports.getFlaresByClass = async (req, res) => {
  try {
    const { classType } = req.params;
    const flares = await Flare.find({
      classType: new RegExp(`^${classType}`, 'i')
    }).sort({ peakTime: -1 });
    res.json(flares);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get statistics
exports.getStats = async (req, res) => {
  try {
    const total = await Flare.countDocuments();
    const xClass = await Flare.countDocuments({ classType: /^X/i });
    const mClass = await Flare.countDocuments({ classType: /^M/i });
    const cClass = await Flare.countDocuments({ classType: /^C/i });
    
    res.json({
      total,
      xClass,
      mClass,
      cClass
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get latest 10 flares
exports.getLatestFlares = async (req, res) => {
  try {
    const flares = await Flare.find().sort({ peakTime: -1 }).limit(10);
    res.json(flares);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Search flares
exports.searchFlares = async (req, res) => {
  try {
    const { query } = req.query;
    const flares = await Flare.find({
      $or: [
        { flrID: new RegExp(query, 'i') },
        { classType: new RegExp(query, 'i') }
      ]
    }).sort({ peakTime: -1 });
    res.json(flares);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Create a new flare (for seeding from NASA API)
exports.createFlare = async (req, res) => {
  try {
    const { flrID, classType, peakTime } = req.body;
    
    // Check if flare already exists
    const existing = await Flare.findOne({ flrID });
    if (existing) {
      return res.json(existing);
    }

    const flare = new Flare({
      flrID,
      classType,
      peakTime: new Date(peakTime)
    });
    
    await flare.save();
    res.status(201).json(flare);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get flares by date range
exports.getFlaresByDateRange = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const flares = await Flare.find({
      peakTime: {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      }
    }).sort({ peakTime: -1 });
    res.json(flares);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get flares grouped by date for chart
exports.getFlaresByDate = async (req, res) => {
  try {
    const flares = await Flare.find().sort({ peakTime: -1 });
    const grouped = {};
    
    flares.forEach(f => {
      const date = f.peakTime ? f.peakTime.toISOString().split('T')[0] : 'unknown';
      grouped[date] = (grouped[date] || 0) + 1;
    });

    const result = Object.keys(grouped).map(date => ({
      date,
      count: grouped[date]
    })).sort((a, b) => a.date.localeCompare(b.date));

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Seed flare for testing
exports.seedFlare = async (req, res) => {
  try {
    const sample = {
      flrID: 'TEST-001',
      classType: 'C1.0',
      peakTime: new Date().toISOString()
    };
    const flare = await Flare.create(sample);
    res.json(flare);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};
