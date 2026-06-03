# GameShop — дані для презентації

## 1. Маршрути API (Роути)

### `server.js` — підключення роутів

```javascript
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/analytics', analyticsRoutes);
```

### `routes/gameRoutes.js`

```javascript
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
```

### `routes/authRoutes.js`

```javascript
const express = require('express');
const { register, login } = require('../controllers/authController');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);

module.exports = router;
```

### `routes/analyticsRoutes.js`

```javascript
const express = require('express');
const { getAnalyticsStats } = require('../controllers/orderController');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

router.get('/stats', requireAdmin, getAnalyticsStats);

module.exports = router;
```

### `routes/orderRoutes.js`

```javascript
const express = require('express');
const {
  getOrders,
  getOrderById,
  createOrder,
  updateOrderStatus,
  deleteOrder,
} = require('../controllers/orderController');
const validateObjectId = require('../middleware/validateObjectId');

const router = express.Router();

router.route('/').get(getOrders).post(createOrder);
router
  .route('/:id')
  .get(validateObjectId(), getOrderById)
  .patch(validateObjectId(), updateOrderStatus)
  .delete(validateObjectId(), deleteOrder);

module.exports = router;
```

---

## 2. Схеми даних (Mongoose моделі)

### `models/Game.js`

```javascript
const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Review username is required'],
      trim: true,
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating must be at most 5'],
    },
    comment: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: true }
);

const gameSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      unique: true,
      trim: true,
    },
    genre: {
      type: String,
      required: [true, 'Genre is required'],
      trim: true,
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
    },
    stock: {
      type: Number,
      required: [true, 'Stock is required'],
      min: [0, 'Stock cannot be negative'],
    },
    developer: {
      type: String,
      trim: true,
      default: '',
    },
    reviews: {
      type: [reviewSchema],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Game', gameSchema);
```

### `models/User.js`

```javascript
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      minlength: [2, 'Username must be at least 2 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [5, 'Password must be at least 5 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ['customer', 'admin'],
        message: 'Role must be customer or admin',
      },
      default: 'customer',
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) {
    return next();
  }

  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    _id: this._id,
    username: this.username,
    email: this.email,
    role: this.role,
  };
};

module.exports = mongoose.model('User', userSchema);
```

### `models/Order.js`

```javascript
const mongoose = require('mongoose');

const orderGameSchema = new mongoose.Schema(
  {
    gameId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Game',
      required: [true, 'Game ID is required'],
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Quantity must be at least 1'],
    },
    priceAtPurchase: {
      type: Number,
      required: [true, 'Price at purchase is required'],
      min: [0, 'Price at purchase cannot be negative'],
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    games: {
      type: [orderGameSchema],
      validate: {
        validator: (v) => Array.isArray(v) && v.length > 0,
        message: 'Order must contain at least one game',
      },
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0, 'Total amount cannot be negative'],
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'completed', 'cancelled'],
        message: 'Status must be pending, completed, or cancelled',
      },
      default: 'pending',
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
```

---

## 3. Логіка запитів (Контролери)

### `controllers/orderController.js` — створення замовлення та `$inc` складу

```javascript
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
```

### `controllers/orderController.js` — Aggregation Pipeline (виторг + топ-3 ігор)

```javascript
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
```

---

## 4. Фронтенд (Клієнтські запити)

### `public/js/app.js` — Fetch API (обгортка)

```javascript
const API = '/api';

async function api(path, options = {}) {
  const user = getCurrentUser();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (user?._id) {
    headers['X-User-Id'] = user._id;
  }

  const res = await fetch(`${API}${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data.errors?.join('; ') ||
      data.message ||
      `Помилка ${res.status}`;
    throw new Error(msg);
  }
  return data;
}
```

### `public/js/app.js` — оформлення замовлення з кошика (`POST /api/orders`)

```javascript
async function checkout() {
  const user = getCurrentUser();
  if (!user) {
    showToast('Увійдіть або зареєструйтесь, щоб оформити замовлення', 'error');
    openAuthModal('login');
    return;
  }
  if (state.cart.length === 0) return;

  try {
    const body = {
      userId: user._id,
      games: state.cart.map((i) => ({
        gameId: i._id,
        quantity: i.quantity,
      })),
    };
    const { data } = await api('/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    showToast(`Замовлення оформлено — ${formatPrice(data.totalAmount)}`, 'success');
    state.cart = [];
    updateCartBadge();
    renderCart();
    loadGames();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
```
