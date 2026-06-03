# GameShop — посібник для захисту проєкту

Персональний технічний довідник на основі **реального коду** репозиторію GameShop (Node.js + Express + MongoDB + ванільний фронтенд у `public/`).

---

## 1. Сценарій демонстрації працездатності системи

### Перед показом (1–2 хвилини)

1. Запустити MongoDB (локально або Atlas).
2. У терміналі в папці проєкту:
   ```bash
   npm install
   copy .env.example .env
   npm run dev
   ```
3. Переконатися, що в консолі є рядки:
   - `MongoDB connected: ...`
   - `Перевірка каталогу: N ігор у базі` (якщо 0 — з’явиться `База даних успішно наповнена іграми!`)
4. Відкрити в браузері: **http://localhost:5000/**

Опційно для «чистого» демо: `npm run seed` (повне перезаповнення users/games/orders), потім знову `npm run dev`.

---

### Блок A — Клієнт (роль `customer`)

| Крок | Дія в інтерфейсі | Що підтверджуємо |
|------|------------------|------------------|
| A1 | **Реєстрація** → кнопка «Реєстрація» → заповнити username, email, password → «Створити акаунт» | `POST /api/auth/register`, збереження в `users`, роль `customer`, сесія в `localStorage` |
| A2 | Переконатися, що в шапці **немає** вкладки «Аналітика» і кнопки «Додати гру» | Розділення прав на фронтенді (`applyRoleUI`) |
| A3 | **Каталог** → фільтр жанру (наприклад, RPG) → кнопка сортування ціни | `GET /api/games?genre=...&sort=price&order=...` |
| A4 | На картці гри натиснути **«Купити»** 2 рази (або збільшити qty у кошику) | Локальний кошик у `state.cart`, badge у шапці |
| A5 | Відкрити **«Кошик»** (іконка справа) → перевірити суму та «Доступно ключів: N» | Перевірка `stock` на фронтенді (`syncCartStock`) |
| A6 | **«Оформити замовлення»** | `POST /api/orders` з `userId` з `localStorage`, створення документа в `orders` |
| A7 | Повернутися в **Каталог** → знайти ту саму гру → переконатися, що **кількість ключів на складі зменшилась** | `Game.findOneAndUpdate` + `$inc: { stock: -quantity }` у `createOrder` |
| A8 | Розгорнути **«Відгуки»** на картці → додати відгук (нік підставляється з акаунта) | `POST /api/games/:id/reviews`, вкладений масив `reviews` |

**Що сказати викладачу:** «Магазин продає цифрові ключі; одна гра може бути в кошику в кількох екземплярах; після замовлення склад оновлюється атомарно на сервері».

---

### Блок B — Адміністратор (роль `admin`)

| Крок | Дія в інтерфейсі | Що підтверджуємо |
|------|------------------|------------------|
| B1 | **Вийти** → **Вхід** як admin: `admin` або `admin@gameshop.com`, пароль `admin` | `POST /api/auth/login`, у шапці «admin (адмін)» |
| B2 | З’явилися вкладка **«Аналітика»** і кнопка **«Додати гру»** | `role === 'admin'` |
| B3 | **Додати гру** → модальне вікно → заповнити поля → «Додати» | `POST /api/games` + middleware `requireAdmin` |
| B4 | На картці нової гри — **Редагувати** / **Видалити** (видимі лише адміну) | `PUT` / `DELETE /api/games/:id` |
| B5 | Вкладка **«Аналітика»** → **«Оновити статистику»** | `GET /api/analytics/stats` (aggregation + `User.countDocuments`, `Order.countDocuments`) |
| B6 | Показати на екрані: **виторг**, **топ-3**, **низький запас (&lt;5)**, **кількість користувачів і замовлень** | Результати `getAnalyticsStats` |

---

### Блок C — Підтвердження через API (якщо викладач просить «не лише UI»)

У терміналі або Postman:

```http
GET http://localhost:5000/api/health
GET http://localhost:5000/api/games?genre=RPG
GET http://localhost:5000/api/analytics/stats
Header: X-User-Id: <_id адміна з localStorage>
```

---

## 2. Пояснення структури СУБД MongoDB

### Колекції проєкту

| Колекція Mongoose | Файл моделі | Призначення |
|-------------------|-------------|-------------|
| `games` | `models/Game.js` | Каталог ігор + вкладені відгуки |
| `users` | `models/User.js` | Користувачі, автентифікація, ролі |
| `orders` | `models/Order.js` | Замовлення з посиланнями на user і games |

Підключення: `config/db.js` → `mongoose.connect(MONGODB_URI)`; при старті — `bootstrapUsers()` та `seedGamesIfEmpty()`.

---

### Колекція `games` — вкладені документи `reviews`

У `models/Game.js` відгуки описані окремою підсхемою `reviewSchema` і зберігаються **всередині документа гри**:

```javascript
reviews: {
  type: [reviewSchema],
  default: [],
}
```

**Чому Embedded Documents, а не окрема колекція `reviews`?**

1. **Логічна цілісність:** відгук не існує окремо від гри в нашому домені — це коментар до конкретного товару.
2. **Швидке читання:** `GET /api/games/:id` одразу повертає гру з усіма відгуками без `$lookup` і другого запиту.
3. **Простий запис:** у `gameController.addReview` — `game.reviews.push(req.body); await game.save();` — одна операція оновлення документа.
4. **Обмежений розмір:** для навчального проєкту масив відгуків на одну гру невеликий; ризик документа 16 MB у нас не актуальний.

**Компроміс:** якщо відгуків стане дуже багато, краще винести в окрему колекцію з `gameId`. У нашій реалізації це свідомий спрощений патерн для ІНДЗ.

---

### Колекція `orders` — посилання через `ObjectId`

У `models/Order.js`:

- **`userId`** — `ObjectId`, `ref: 'User'` — хто оформив замовлення.
- **`games[].gameId`** — `ObjectId`, `ref: 'Game'` — які ігри куплені.
- **`games[].quantity`**, **`priceAtPurchase`** — знімок на момент покупки (ціна могла змінитися в каталозі пізніше).

**Чому Reference (ObjectId), а не вкладення повної гри в замовлення?**

1. **Один документ гри — одне джерело правди** для назви, жанру, поточного `stock`; замовлення зберігає лише ID + кількість + ціну на момент покупки.
2. **Уникнення дублювання** великих об’єктів у кожному замовленні.
3. **Populate при читанні:** у `getOrders` / `createOrder` використовується `.populate('userId', ...)` та `.populate('games.gameId', 'title genre price')` — зручно для API-відповіді.

**Зв’язок у транзакційному сенсі:** при `POST /api/orders` сервер перевіряє існування `User` і кожної `Game`, потім зменшує `stock` через `$inc`.

---

### Колекція `users`

- Поля: `username`, `email`, `password` (хеш bcrypt, `select: false`), `role` (`customer` | `admin`).
- Пароль не повертається в API — лише `toPublicJSON()`: `_id`, `username`, `email`, `role`.

---

## 3. Демонстрація реалізації CRUD-операцій

Нижче — **CRUD для сутності «гра» (каталог ігор)**. Це основна сутність з повним набором операцій у завданні.

### Маршрутизація

| HTTP | URL | Файл роуту | Middleware |
|------|-----|------------|------------|
| GET | `/api/games` | `routes/gameRoutes.js` | — |
| GET | `/api/games/:id` | `routes/gameRoutes.js` | `validateObjectId` |
| POST | `/api/games` | `routes/gameRoutes.js` | `requireAdmin` |
| PUT | `/api/games/:id` | `routes/gameRoutes.js` | `validateObjectId`, `requireAdmin` |
| DELETE | `/api/games/:id` | `routes/gameRoutes.js` | `validateObjectId`, `requireAdmin` |
| POST | `/api/games/:id/reviews` | `routes/gameRoutes.js` | `validateObjectId` |

Підключення в `server.js`: `app.use('/api/games', gameRoutes);`

---

### Create (Створення)

- **Функція:** `createGame` у `controllers/gameController.js`
- **Код:** `const game = await Game.create(req.body);`
- **UI:** модальне «Нова гра» → `POST` через `public/js/app.js` (`form-add-game`)
- **Доступ:** лише `admin` (`requireAdmin`)

---

### Read (Читання)

- **Список:** `getGames` — `Game.find(filter).sort(...)`  
  - Фільтр: `?genre=RPG` (regex, без урахування регістру)  
  - Сортування: `?sort=price&order=asc|desc`
- **Один документ:** `getGameById` — `Game.findById(req.params.id)`
- **UI:** вкладка «Каталог», `loadGames()` → `GET /api/games?...`

---

### Update (Оновлення)

- **Функція:** `updateGame` у `controllers/gameController.js`
- **Код:** `Game.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })`
- **UI:** кнопка «Редагувати» на картці → модальне вікно → `PUT /api/games/:id`
- **Доступ:** лише `admin`

**Додатково (не класичний CRUD поля гри, але маніпуляція даними):**  
`addReview` — додає вкладений елемент у `reviews[]` через `push` + `save()`.

---

### Delete (Видалення)

- **Функція:** `deleteGame` у `controllers/gameController.js`
- **Код:** `Game.findByIdAndDelete(req.params.id)`
- **UI:** кнопка «Видалити» на картці (підтвердження `confirm`)
- **Доступ:** лише `admin`

---

### Інші сутності (коротко для відповідей)

| Сутність | Create | Read | Update | Delete |
|----------|--------|------|--------|--------|
| **User** | `POST /api/users`, `POST /api/auth/register` | `GET /api/users`, `GET /api/users/:id` | `PUT /api/users/:id` | `DELETE /api/users/:id` |
| **Order** | `POST /api/orders` → `createOrder` | `GET /api/orders`, `GET /api/orders/:id` | `PATCH /api/orders/:id` → `updateOrderStatus` | `DELETE /api/orders/:id` |

Контролери замовлень: `controllers/orderController.js`.  
Контролери користувачів: `controllers/userController.js`.  
Авторизація: `controllers/authController.js` (`register`, `login`).

---

## 4. Детальний аналіз запитів агрегації (Aggregation Queries)

Реалізація: функція **`getAnalyticsStats`** у `controllers/orderController.js`.  
Ендпоїнт: **`GET /api/analytics/stats`** (`routes/analyticsRoutes.js`, захист `requireAdmin`).

Виконується **`Promise.all`** з п’яти паралельних запитів. Нижче — розбір тих, що використовують **aggregation pipeline**.

---

### Pipeline 1 — Загальний фінансовий виторг

```javascript
Order.aggregate([
  { $match: { status: 'completed' } },
  {
    $group: {
      _id: null,
      totalRevenue: { $sum: '$totalAmount' },
      completedOrdersCount: { $sum: 1 },
    },
  },
])
```

| Стадія | Оператор | Роль у нашій системі |
|--------|----------|----------------------|
| 1 | **`$match`** | Залишає лише **завершені** замовлення (`status: 'completed'`). Виторг рахуємо тільки по реально завершених продажах, не по `pending` / `cancelled`. |
| 2 | **`$group`** | Зводить усі відфільтровані документи в **один підсумковий рядок** (`_id: null`). `totalRevenue` — сума полів `totalAmount`; `completedOrdersCount` — кількість документів (`$sum: 1`). |

**Результат на UI:** картки «Загальний виторг» та «Завершених замовлень» (`#stat-revenue`, `#stat-orders-count`).

---

### Pipeline 2 — Топ-3 найпопулярніші ігри за продажами

```javascript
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
])
```

| Стадія | Оператор | Роль у нашій системі |
|--------|----------|----------------------|
| 1 | **`$unwind`** | Розгортає масив `games` у замовленні: **одне замовлення з кількома іграми** → кілька рядків (по одному на позицію). Без цього неможливо коректно підсумувати quantity по `gameId`. |
| 2 | **`$group`** | Групує по `games.gameId`, підсумовує **`totalSold`** = сума `games.quantity` по всіх замовленнях. |
| 3 | **`$sort`** | Сортує за спаданням продажів — лідери зверху. |
| 4 | **`$limit`** | Бере лише **топ-3** для адмін-панелі. |
| 5 | **`$lookup`** | Аналог JOIN: підтягує документ з колекції **`games`** за `_id`, щоб показати **назву та жанр**, а не лише ObjectId. |
| 6 | **`$unwind`** | Розгортає масив `game` після lookup (один об’єкт на рядок). |
| 7 | **`$project`** | Формує чисту відповідь API: `title`, `genre`, `totalSold`, `gameId` — без зайвих полів. |

**Результат на UI:** блок «Топ-3 за продажами» (`#top-games-grid`).

---

### Pipeline 3 — Низький запас на складі (Low Stock Alert)

```javascript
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
])
```

| Стадія | Оператор | Роль у нашій системі |
|--------|----------|----------------------|
| 1 | **`$match`** | Відбирає ігри, де **ключів на складі менше 5** — сигнал для адміна поповнити склад. |
| 2 | **`$sort`** | Сортує за зростанням `stock` — найкритичніші (0–1 ключ) зверху списку. |
| 3 | **`$project`** | Повертає лише потрібні поля для відображення в списку на вкладці «Аналітика». |

**Результат на UI:** секція «Низький запас ключів (&lt; 5)» (`#low-stock-list`).

---

### Додаткові метрики (не aggregation, але в тому ж ендпоїнті)

- **`User.countDocuments()`** — загальна кількість зареєстрованих користувачів.
- **`Order.countDocuments()`** — загальна кількість створених замовлень (усі статуси).

Відповідь збирається в один об’єкт `data` і відображається після натискання «Оновити статистику» у `loadAnalytics()` (`public/js/app.js`).

---

## 5. Питання та відповіді щодо архітектури

### Питання 1. Чому ви обрали MongoDB, а не реляційну SQL-базу для інтернет-магазину?

**Відповідь:** У нашому проєкті різні сутності мають різну природу даних. Відгуки логічно **вкладені в гру** (`reviews[]` у `models/Game.js`) — в SQL це окрема таблиця з FK. Замовлення містять **масив позицій** (`games[]`) і посилання на користувача через **ObjectId** — зручно моделювати документом. Aggregation Pipeline (`$match`, `$group`, `$unwind`, `$lookup` у `getAnalyticsStats`) дає звіти без складних JOIN у кількох запитах. Завдання ІНДЗ орієнтоване на NoSQL і Mongoose — наш стек це відображає.

---

### Питання 2. Як фронтенд взаємодіється з бекендом? Чому не React і не JWT?

**Відповідь:** Статика з `public/` роздається через `express.static('public')` у `server.js`. Клієнтський код — **ванільний JavaScript** у `public/js/app.js`, запити через **`fetch`** у функції `api()`. Тіло запитів — **JSON** (`Content-Type: application/json`). Після логіну/реєстрації об’єкт користувача (`_id`, `username`, `email`, `role`) зберігається в **`localStorage`** (ключ `gameshop_user`). Для адмін-запитів додається заголовок **`X-User-Id`**, який перевіряє `middleware/requireAdmin.js` — роль береться з БД, а не лише з клієнта. JWT у проєкті свідомо не використовується для спрощення навчальної реалізації; сесія — це збережений профіль у браузері.

---

### Питання 3. Як гарантується, що звичайний користувач не видалить гру або не відкриє аналітику?

**Відповідь:** Двохрівневий захист. **Бекенд:** `requireAdmin` на `POST/PUT/DELETE /api/games` і `GET /api/analytics/stats` — без валідного `X-User-Id` і ролі `admin` у колекції `users` повертається 401/403. **Фронтенд:** `applyRoleUI()` ховає елементи з класом `admin-only` (вкладка «Аналітика», «Додати гру», кнопки редагування/видалення); `renderGames()` не рендерить admin-кнопки для `customer`. Навіть якщо хтось викличе API вручну без прав — сервер відхилить запит.

---

### Питання 4. Що відбувається при оформленні замовлення, якщо на складі недостатньо ключів?

**Відповідь:** У `createOrder` для кожної позиції виконується атомарне оновлення:

```javascript
Game.findOneAndUpdate(
  { _id: item.gameId, stock: { $gte: quantity } },
  { $inc: { stock: -quantity } },
  { new: true }
);
```

Умова `stock: { $gte: quantity }` у фільтрі означає: оновлення відбудеться **лише якщо** ключів достатньо. Якщо ні — `updated === null`, повертається **400** з повідомленням `Insufficient stock`. На фронтенді в кошику `syncCartStock()` та кнопка «+» не дозволяють перевищити `item.stock` до відправки запиту.

---

### Питання 5. Навіщо в замовленні зберігається `priceAtPurchase`, якщо ціна є в каталозі?

**Відповідь:** У `models/Order.js` поле `priceAtPurchase` фіксує **ціну на момент покупки**. Адмін може змінити `price` гри через `PUT /api/games/:id`, але історичні замовлення та розрахунок виторгу в aggregation (`$sum: '$totalAmount'`) залишаються коректними для тих транзакцій, що вже відбулися. Це стандартний патерн знімка даних (snapshot) у e-commerce.

---

### Питання 6. Чому `$unwind` обов’язковий у топі продажів, а не просто `$group` по замовленнях?

**Відповідь:** Документ `Order` містить **масив** `games`. Одне замовлення може включати Cyberpunk ×2 і Elden Ring ×1. Без `$unwind` групування йшло б по всьому замовленню, а не по `gameId`. `$unwind: '$games'` перетворює кожну позицію в окремий рядок pipeline, після чого `$group` по `$games.gameId` коректно підсумовує **`quantity`** з усіх замовлень — саме це й є «кількість проданих ключів».

---

### Питання 7. Де в проєкті реалізована валідація даних і обробка помилок?

**Відповідь:** **Mongoose-схеми** (`required`, `min`, `enum` для `role` і `status`, `match` для email) — перша лінія захисту при `create`/`save`/`findByIdAndUpdate` з `runValidators: true`. **Контролери** перевіряють бізнес-логіку (порожній кошик, існування user/game, дублікат email при реєстрації). **`middleware/errorHandler.js`** — централізована обробка `ValidationError`, `CastError`, duplicate key (11000). **Фронтенд:** `showToast()` і `showFormError()` виводять `message` / `errors` з відповіді API користувачу.

---

## Швидка шпаргалка перед захистом

| Тема | Файл / місце |
|------|----------------|
| Старт сервера | `server.js` → `startServer()` → `connectDB()` |
| Автозаповнення ігор | `config/db.js` → `seedGamesIfEmpty()` |
| Admin за замовчуванням | `config/db.js` → `bootstrapUsers()` |
| CRUD ігор | `controllers/gameController.js` + `routes/gameRoutes.js` |
| Замовлення + `$inc` | `controllers/orderController.js` → `createOrder` |
| Aggregation | `controllers/orderController.js` → `getAnalyticsStats` |
| Клієнт, кошик | `public/js/app.js` → `checkout()`, `api()` |
| Код для слайдів | `presentation_data.md` |

Успіхів на захисті.
