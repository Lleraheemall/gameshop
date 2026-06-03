# GameShop — REST API (MongoDB / Mongoose)

Інтернет-магазин відеоігор. Backend на Node.js, Express та MongoDB для індивідуального проєкту з дисципліни «Основи інженерії даних».

## Вимоги

- Node.js 18+
- MongoDB (локально або MongoDB Atlas)

## Швидкий старт

```bash
cd GameShop
npm install
copy .env.example .env
npm run seed
npm run dev
```

Перевірка: `GET http://localhost:5000/api/health`

## Колекції MongoDB

| Колекція | Опис |
|----------|------|
| `users` | Користувачі (`username`, `email`, `role`) |
| `games` | Ігри з вкладеними `reviews[]` |
| `orders` | Замовлення з `userId` (ref) та масивом `games[]` (ref + quantity) |

## API Endpoints

### Health

- `GET /api/health` — статус сервера

### Auth

- `POST /api/auth/register` — реєстрація (`username`, `email`, `password`)
- `POST /api/auth/login` — вхід (`email`, `password`), повертає `{ _id, username, email, role }`

### Users (CRUD)

- `GET /api/users` — список користувачів
- `GET /api/users/:id` — один користувач
- `POST /api/users` — створення
- `PUT /api/users/:id` — оновлення
- `DELETE /api/users/:id` — видалення

### Games (CRUD + фільтрація / сортування)

- `GET /api/games?genre=RPG&sort=price&order=asc` — список (фільтр за жанром, сортування за ціною)
- `GET /api/games/:id` — одна гра
- `POST /api/games` — створення
- `PUT /api/games/:id` — оновлення
- `DELETE /api/games/:id` — видалення
- `POST /api/games/:id/reviews` — додати відгук (вкладений документ)

### Orders

- `GET /api/orders?status=completed&userId=...` — список замовлень
- `GET /api/orders/:id` — одне замовлення
- `POST /api/orders` — створення (автоматичний розрахунок `totalAmount`, зменшення `stock`)
- `PATCH /api/orders/:id` — оновлення статусу
- `DELETE /api/orders/:id` — видалення

### Analytics (Aggregation Pipeline)

- `GET /api/analytics/stats` — загальний виторг (completed orders) + топ-3 ігор за продажами

## Приклади запитів (curl)

### Створити гру

```bash
curl -X POST http://localhost:5000/api/games \
  -H "Content-Type: application/json" \
  -d "{\"title\":\"New Game\",\"genre\":\"Action\",\"price\":19.99,\"stock\":5,\"developer\":\"Studio X\"}"
```

### Фільтр і сортування

```bash
curl "http://localhost:5000/api/games?genre=RPG&sort=price&order=desc"
```

### Створити замовлення

```bash
curl -X POST http://localhost:5000/api/orders \
  -H "Content-Type: application/json" \
  -d "{\"userId\":\"USER_ID\",\"games\":[{\"gameId\":\"GAME_ID\",\"quantity\":1}]}"
```

### Аналітика

```bash
curl http://localhost:5000/api/analytics/stats
```

## Aggregation Pipeline (приклади для записки)

**Загальний виторг (completed):**

```javascript
db.orders.aggregate([
  { $match: { status: 'completed' } },
  { $group: { _id: null, totalRevenue: { $sum: '$totalAmount' } } }
]);
```

**Топ-3 ігор за кількістю проданих копій:**

```javascript
db.orders.aggregate([
  { $unwind: '$games' },
  { $group: { _id: '$games.gameId', totalSold: { $sum: '$games.quantity' } } },
  { $sort: { totalSold: -1 } },
  { $limit: 3 }
]);
```

## Сценарій для захисту

1. `npm run seed` — наповнити БД тестовими даними.
2. `GET /api/games?genre=RPG` — показати фільтрацію.
3. `POST /api/games` — CRUD (create).
4. `GET /api/games/:id` — read.
5. `PUT /api/games/:id` — update.
6. `POST /api/orders` — створення замовлення з розрахунком суми.
7. `PATCH /api/orders/:id` — змінити статус на `completed`.
8. `GET /api/analytics/stats` — aggregation (виторг + топ-3).
9. Пояснити вкладені документи `reviews` та `games` у замовленні.

## Структура проєкту

```
config/db.js
controllers/
middleware/
models/
routes/
scripts/seed.js
server.js
```
