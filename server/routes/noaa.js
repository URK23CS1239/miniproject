const express = require('express');
const router = express.Router();
const { getNOAAEvents, syncNOAA } = require('../controllers/noaaController');

router.get('/events', getNOAAEvents);
router.post('/sync', syncNOAA);

module.exports = router;
