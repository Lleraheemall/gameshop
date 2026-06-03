const mongoose = require('mongoose');
const Game = require('../models/Game');
const User = require('../models/User');

const DEFAULT_GAMES = [
  { title: 'Cyberpunk 2077', genre: 'RPG', price: 59.99, stock: 120, developer: 'CD Projekt Red', reviews: [] },
  { title: 'Elden Ring', genre: 'RPG', price: 49.99, stock: 85, developer: 'FromSoftware', reviews: [] },
  { title: 'Grand Theft Auto V', genre: 'Action', price: 29.99, stock: 200, developer: 'Rockstar Games', reviews: [] },
  { title: 'EA Sports FC 26', genre: 'Sports', price: 69.99, stock: 90, developer: 'EA Sports', reviews: [] },
  { title: 'Red Dead Redemption 2', genre: 'Action', price: 39.99, stock: 75, developer: 'Rockstar Games', reviews: [] },
  { title: 'Counter-Strike 2', genre: 'Shooter', price: 0, stock: 500, developer: 'Valve', reviews: [] },
  { title: 'DOOM Eternal', genre: 'Shooter', price: 19.99, stock: 60, developer: 'id Software', reviews: [] },
  { title: "Sid Meier's Civilization VI", genre: 'Strategy', price: 29.99, stock: 45, developer: 'Firaxis Games', reviews: [] },
  { title: 'The Witcher 3: Wild Hunt', genre: 'RPG', price: 39.99, stock: 110, developer: 'CD Projekt Red', reviews: [] },
  { title: 'Hades II', genre: 'RPG', price: 29.99, stock: 55, developer: 'Supergiant Games', reviews: [] },
  { title: 'Forza Horizon 5', genre: 'Racing', price: 49.99, stock: 70, developer: 'Playground Games', reviews: [] },
  { title: "Baldur's Gate 3", genre: 'RPG', price: 59.99, stock: 95, developer: 'Larian Studios', reviews: [] },
];

const seedGamesIfEmpty = async () => {
  const count = await Game.countDocuments();
  console.log(`Перевірка каталогу: ${count} ігор у базі`);

  if (count === 0) {
    await Game.insertMany(DEFAULT_GAMES);
    console.log('База даних успішно наповнена іграми!');
    return;
  }

  const existingTitles = new Set(
    (await Game.find().select('title')).map((g) => g.title)
  );
  const missing = DEFAULT_GAMES.filter((g) => !existingTitles.has(g.title));

  if (missing.length > 0) {
    await Game.insertMany(missing);
    console.log(`Додано ${missing.length} ігор до каталогу`);
  }
};

const bootstrapUsers = async () => {
  const { deletedCount } = await User.deleteMany({ role: { $ne: 'admin' } });
  if (deletedCount > 0) {
    console.log(`Видалено користувачів (не admin): ${deletedCount}`);
  }

  let admin = await User.findOne({ email: 'admin@gameshop.com' }).select('+password');

  if (!admin) {
    await User.create({
      username: 'admin',
      email: 'admin@gameshop.com',
      password: 'admin',
      role: 'admin',
    });
    console.log('Створено admin: admin@gameshop.com / admin (або логін: admin)');
    return;
  }

  let changed = false;

  if (admin.role !== 'admin') {
    admin.role = 'admin';
    changed = true;
  }

  if (!admin.password) {
    admin.password = 'admin';
    changed = true;
    console.log('Пароль admin відновлено (у документі не було хешу)');
  }

  if (changed) {
    await admin.save();
  }
};

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGODB_URI is not defined in .env');
  }

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`MongoDB connected: ${conn.connection.host}`);

  await bootstrapUsers();
  await seedGamesIfEmpty();
};

module.exports = connectDB;
