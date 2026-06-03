# Специфікація проєкту: Інтернет-магазин відеоігор "GameShop"

Цей документ є технічним завданням для розробки REST API на Node.js, Express та MongoDB/Mongoose. 

## 1. Технологічний стек

- **Backend:** Node.js, Express.js
- **База даних:** MongoDB (через Mongoose ORM)
- **Валідація та обробка помилок:** Вбудована валідація Mongoose + блоки try/catch
- **Додатково:** dotenv (для конфігурації зміних оточення)

## 2. Архітектура бази даних (Схеми Mongoose)

### Колекція `games` (Товари та вкладені документи)

- `_id`: ObjectId
- `title`: String (обов'язкове, валідація на унікальність)
- `genre`: String (обов'язкове)
- `price`: Number (обов'язкове, валідація: мінімум 0)
- `stock`: Number (обов'язкове, кількість копій на складі)
- `developer`: String
- `reviews`: Масив вкладених об'єктів (Embedded Documents):
  - `username`: String
  - `rating`: Number (валідація: від 1 до 5)
  - `comment`: String

### Колекція `users` (Користувачі)

- `_id`: ObjectId
- `username`: String (обов'язкове)
- `email`: String (обов'язкове, валідація на формат email)
- `role`: String (значення: 'customer' або 'admin', за замовчуванням 'customer')

### Колекція `orders` (Замовлення та зв'язки DBRef/ObjectId)

- `_id`: ObjectId
- `userId`: ObjectId (Зв'язок / Reference на колекцію `users`)
- `games`: Масив об'єктів:
  - `gameId`: ObjectId (Зв'язок / Reference на колекцію `games`)
  - `quantity`: Number (мінімум 1)
  - `priceAtPurchase`: Number (фіксація ціни на момент покупки)
- `totalAmount`: Number (загальна сума замовлення)
- `status`: String (значення: 'pending', 'completed', 'cancelled')
- `createdAt`: Date (за замовчуванням [Date.now](http://Date.now))

## 3. Вимоги до REST API (Маршрути та CRUD)

Проєкт повинен мати такі робочі ендпоїнти, які використовують стандартні методи Mongoose:

### Ігри (Games CRUD):

- `POST /api/games` -> Створення гри `insertOne` / `save`)
- `GET /api/games` -> Отримання всіх ігор (з реалізацією сортування за ціною та фільтрацією за жанром через `.find().sort()`)
- `GET /api/games/:id` -> Отримання однієї гри за ID `findOne` / `findById`)
- `PUT /api/games/:id` -> Оновлення даних гри `updateOne` / `findByIdAndUpdate`)
- `DELETE /api/games/:id` -> Видалення гри `deleteOne` / `findByIdAndDelete`)

### Замовлення (Orders):

- `POST /api/orders` -> Створення замовлення (розрахунок `totalAmount` на основі кількості та цін ігор)
- `GET /api/orders` -> Отримання списку всіх замовлення

## 4. Вимоги до аналітики (Aggregation Pipeline)

Необхідно реалізувати ендпоїнт `GET /api/analytics/stats`, який повертає аналітику через агрегаційні конвеєри MongoDB:

1. **Загальний виторг:** Агрегація колекції `orders`, яка фільтрує статус 'completed' `$match`) та підраховує суму всіх `totalAmount` `$group`, `$sum`).
2. **Топ-3 найпопулярніші ігри:** Агрегація колекції `orders`, яка розгортає масив ігор `$unwind`), групує за `gameId`, рахує сумарну кількість проданих копій, сортує за спаданням `$sort`) та лімітує до 3 результатів `$limit`).