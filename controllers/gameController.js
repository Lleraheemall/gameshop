const Game = require('../models/Game');

const getGames = async (req, res, next) => {
  try {
    const filter = {};

    if (req.query.genre) {
      filter.genre = { $regex: req.query.genre, $options: 'i' };
    }

    const sortField = req.query.sort === 'price' ? 'price' : 'createdAt';
    const sortOrder = req.query.order === 'asc' ? 1 : -1;

    const games = await Game.find(filter).sort({ [sortField]: sortOrder });

    res.json({ success: true, count: games.length, data: games });
  } catch (error) {
    next(error);
  }
};

const getGameById = async (req, res, next) => {
  try {
    const game = await Game.findById(req.params.id);

    if (!game) {
      return res.status(404).json({ success: false, message: 'Game not found' });
    }

    res.json({ success: true, data: game });
  } catch (error) {
    next(error);
  }
};

const createGame = async (req, res, next) => {
  try {
    const game = await Game.create(req.body);
    res.status(201).json({ success: true, data: game });
  } catch (error) {
    next(error);
  }
};

const updateGame = async (req, res, next) => {
  try {
    const game = await Game.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    if (!game) {
      return res.status(404).json({ success: false, message: 'Game not found' });
    }

    res.json({ success: true, data: game });
  } catch (error) {
    next(error);
  }
};

const deleteGame = async (req, res, next) => {
  try {
    const game = await Game.findByIdAndDelete(req.params.id);

    if (!game) {
      return res.status(404).json({ success: false, message: 'Game not found' });
    }

    res.json({ success: true, message: 'Game deleted', data: game });
  } catch (error) {
    next(error);
  }
};

const addReview = async (req, res, next) => {
  try {
    const game = await Game.findById(req.params.id);

    if (!game) {
      return res.status(404).json({ success: false, message: 'Game not found' });
    }

    game.reviews.push(req.body);
    await game.save();

    res.status(201).json({ success: true, data: game });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getGames,
  getGameById,
  createGame,
  updateGame,
  deleteGame,
  addReview,
};
