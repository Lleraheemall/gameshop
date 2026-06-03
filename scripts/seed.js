require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Game = require('../models/Game');
const Order = require('../models/Order');

const seed = async () => {
  try {
    await connectDB();

    await Promise.all([User.deleteMany(), Game.deleteMany(), Order.deleteMany()]);

    const users = await Promise.all([
      User.create({
        username: 'alice',
        email: 'alice@example.com',
        password: 'password123',
        role: 'customer',
      }),
      User.create({
        username: 'bob',
        email: 'bob@example.com',
        password: 'password123',
        role: 'customer',
      }),
      User.create({
        username: 'admin',
        email: 'admin@gameshop.com',
        password: 'password123',
        role: 'admin',
      }),
    ]);

    const games = await Game.insertMany([
      {
        title: 'Cyber Quest',
        genre: 'RPG',
        price: 49.99,
        stock: 20,
        developer: 'Neon Studios',
        reviews: [
          { username: 'alice', rating: 5, comment: 'Amazing world!' },
        ],
      },
      {
        title: 'Space Racer',
        genre: 'Racing',
        price: 29.99,
        stock: 15,
        developer: 'Orbit Games',
        reviews: [{ username: 'bob', rating: 4, comment: 'Fast and fun' }],
      },
      {
        title: 'Dungeon Legends',
        genre: 'RPG',
        price: 39.99,
        stock: 10,
        developer: 'Forge Interactive',
        reviews: [],
      },
    ]);

    await Order.insertMany([
      {
        userId: users[0]._id,
        games: [
          {
            gameId: games[0]._id,
            quantity: 2,
            priceAtPurchase: games[0].price,
          },
          {
            gameId: games[1]._id,
            quantity: 1,
            priceAtPurchase: games[1].price,
          },
        ],
        totalAmount: games[0].price * 2 + games[1].price,
        status: 'completed',
      },
      {
        userId: users[1]._id,
        games: [
          {
            gameId: games[0]._id,
            quantity: 1,
            priceAtPurchase: games[0].price,
          },
        ],
        totalAmount: games[0].price,
        status: 'completed',
      },
      {
        userId: users[0]._id,
        games: [
          {
            gameId: games[2]._id,
            quantity: 1,
            priceAtPurchase: games[2].price,
          },
        ],
        totalAmount: games[2].price,
        status: 'pending',
      },
    ]);

    console.log('Database seeded successfully');
    process.exit(0);
  } catch (error) {
    console.error('Seed error:', error.message);
    process.exit(1);
  }
};

seed();
