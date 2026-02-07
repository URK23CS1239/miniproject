const express = require('express');
const router = express.Router();
const { getDonkiFlares, syncFlares, getLatestSolarImage } = require('../controllers/nasaController');

router.get('/donki/flares', getDonkiFlares);
router.post('/sync', syncFlares);
router.get('/solar-image', getLatestSolarImage);

module.exports = router;
