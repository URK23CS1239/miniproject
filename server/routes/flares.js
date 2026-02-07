const express = require('express');
const router = express.Router();
const {
  getFlares,
  getFlaresByClass,
  getStats,
  getLatestFlares,
  searchFlares,
  createFlare,
  getFlaresByDateRange,
  getFlaresByDate,
  seedFlare
} = require('../controllers/flaresController');

router.get('/', getFlares);
router.get('/stats', getStats);
router.get('/latest', getLatestFlares);
router.get('/search', searchFlares);
router.get('/chart', getFlaresByDate);
router.get('/class/:classType', getFlaresByClass);
router.get('/date-range', getFlaresByDateRange);
router.post('/', createFlare);
router.post('/seed', seedFlare);

module.exports = router;
