const mongoose = require('mongoose');

const FlareSchema = new mongoose.Schema({
  flrID: { type: String, required: true, unique: true },
  classType: { type: String },
  peakTime: { type: Date },
  seededAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Flare', FlareSchema);
