const express = require('express');
const { getAnalyticsStats } = require('../controllers/orderController');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

router.get('/stats', requireAdmin, getAnalyticsStats);

module.exports = router;
