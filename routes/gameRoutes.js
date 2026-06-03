const express = require('express');
const {
  getGames,
  getGameById,
  createGame,
  updateGame,
  deleteGame,
  addReview,
} = require('../controllers/gameController');
const validateObjectId = require('../middleware/validateObjectId');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

router.get('/', getGames);
router.post('/', requireAdmin, createGame);
router.get('/:id', validateObjectId(), getGameById);
router.put('/:id', validateObjectId(), requireAdmin, updateGame);
router.delete('/:id', validateObjectId(), requireAdmin, deleteGame);
router.post('/:id/reviews', validateObjectId(), addReview);

module.exports = router;
