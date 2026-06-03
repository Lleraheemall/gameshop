const Order = require('../models/Order');
const Game = require('../models/Game');
const User = require('../models/User');

const getOrders = async (req, res, next) => {
  try {
    const filter = {};

    if (req.query.status) {
      filter.status = req.query.status;
    }

    if (req.query.userId) {
      filter.userId = req.query.userId;
    }

    const orders = await Order.find(filter)
      .populate('userId', 'username email role')
      .populate('games.gameId', 'title genre price')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: orders.length, data: orders });
  } catch (error) {
    next(error);
  }
};

const getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('userId', 'username email role')
      .populate('games.gameId', 'title genre price');

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    res.json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
};

const createOrder = async (req, res, next) => {
  try {
    const { userId, games, status } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!Array.isArray(games) || games.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Order must include at least one game',
      });
    }

    const orderGames = [];
    let totalAmount = 0;

    for (const item of games) {
      const quantity = item.quantity || 1;

      const game = await Game.findById(item.gameId);
      if (!game) {
        return res.status(404).json({
          success: false,
          message: `Game not found: ${item.gameId}`,
        });
      }

      const priceAtPurchase = game.price;

      const updated = await Game.findOneAndUpdate(
        { _id: item.gameId, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { new: true }
      );

      if (!updated) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for "${game.title}" (available keys: ${game.stock})`,
        });
      }

      totalAmount += priceAtPurchase * quantity;

      orderGames.push({
        gameId: game._id,
        quantity,
        priceAtPurchase,
      });
    }

    const order = await Order.create({
      userId,
      games: orderGames,
      totalAmount,
      status: status || 'pending',
    });

    const populatedOrder = await Order.findById(order._id)
      .populate('userId', 'username email role')
      .populate('games.gameId', 'title genre price');

    res.status(201).json({ success: true, data: populatedOrder });
  } catch (error) {
    next(error);
  }
};

const updateOrderStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ success: false, message: 'Status is required' });
    }

    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    )
      .populate('userId', 'username email role')
      .populate('games.gameId', 'title genre price');

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    res.json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
};

const deleteOrder = async (req, res, next) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    res.json({ success: true, message: 'Order deleted', data: order });
  } catch (error) {
    next(error);
  }
};

const getAnalyticsStats = async (req, res, next) => {
  try {
    const [
      revenueResult,
      topGames,
      lowStockGames,
      totalUsers,
      totalOrders,
    ] = await Promise.all([
      Order.aggregate([
        { $match: { status: 'completed' } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$totalAmount' },
            completedOrdersCount: { $sum: 1 },
          },
        },
      ]),
      Order.aggregate([
        { $unwind: '$games' },
        {
          $group: {
            _id: '$games.gameId',
            totalSold: { $sum: '$games.quantity' },
          },
        },
        { $sort: { totalSold: -1 } },
        { $limit: 3 },
        {
          $lookup: {
            from: 'games',
            localField: '_id',
            foreignField: '_id',
            as: 'game',
          },
        },
        { $unwind: '$game' },
        {
          $project: {
            _id: 0,
            gameId: '$_id',
            title: '$game.title',
            genre: '$game.genre',
            totalSold: 1,
          },
        },
      ]),
      Game.aggregate([
        { $match: { stock: { $lt: 5 } } },
        { $sort: { stock: 1 } },
        {
          $project: {
            _id: 0,
            title: 1,
            genre: 1,
            stock: 1,
            developer: 1,
          },
        },
      ]),
      User.countDocuments(),
      Order.countDocuments(),
    ]);

    const totalRevenue = revenueResult[0]?.totalRevenue ?? 0;
    const completedOrdersCount = revenueResult[0]?.completedOrdersCount ?? 0;

    res.json({
      success: true,
      data: {
        totalRevenue,
        completedOrdersCount,
        topGames,
        lowStockGames,
        totalUsers,
        totalOrders,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getOrders,
  getOrderById,
  createOrder,
  updateOrderStatus,
  deleteOrder,
  getAnalyticsStats,
};
