const express = require('express');
const cors = require('cors');
const TelegramBot = require('node-telegram-bot-api');
const sqlite3 = require('sqlite3').verbose();
const nodemailer = require('nodemailer');

const app = express();
app.use(cors()); // Разрешаем нашему сайту на GitHub слать запросы сюда
app.use(express.json());

// === НАСТРОЙКИ (ВСТАВЬ СВОИ ДАННЫЕ) ===
const BOT_TOKEN = "8812775418:AAH6MIA9oD8AKteFtU2cyiOG4npspqNlqfY"; 
const PORT = process.env.PORT || 3000;

// Подключаем Telegram-бота
const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// Создаем/открываем базу данных SQLite (файл database.db)
const db = new sqlite3.Database('./database.db', (err) => {
    if (err) console.error('Ошибка бд:', err.message);
    console.log('База данных SQLite успешно подключена.');
});

// Создаем таблицу для записей, если её еще нет
db.run(`CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT,
    name TEXT,
    phone TEXT,
    email TEXT,
    time TEXT
)`);

// Временное хранилище для кодов подтверждения (в оперативной памяти)
const verificationCodes = {};

// Бот отвечает на команду /start и дает кнопку
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    bot.sendMessage(chatId, "Привет! Добро пожаловать в BarberShop. Нажми на кнопку ниже, чтобы выбрать удобное время для стрижки 👇", {
        reply_markup: {
            inline_keyboard: [[
                { text: "📅 Онлайн-запись", web_app: { url: `https://gg8675.github.io/barber-app/` } }
            ]]
        }
    });
});

// РОУТ 1: Генерация и отправка кода в Телеграм
app.post('/api/send-code', (req, res) => {
    const { userId, phone } = req.body;
    
    if (!userId || !phone) return res.status(400).send("Данные не полные");

    // Генерируем 4 случайные цифры
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    
    // Сохраняем код в память, привязав к ID пользователя
    verificationCodes[userId] = code;

    // Бот пишет код пользователю в чат бесплатно!
    bot.sendMessage(userId, `🤖 Ваш код подтверждения записи: ${code}. Введите его в окне приложения.`)
        .then(() => res.sendStatus(200))
        .catch((err) => {
            console.error(err);
            res.status(500).send("Не удалось отправить сообщение в ТГ");
        });
});

// РОУТ 2: Проверка кода и запись в базу
app.post('/api/verify-code', (req, res) => {
    const { userId, name, phone, email, time, code } = req.body;

    // Проверяем код из памяти
    if (verificationCodes[userId] && verificationCodes[userId] === code) {
        
        // Код совпал — сохраняем клиента в базу данных SQLite
        const stmt = db.prepare(`INSERT INTO bookings (userId, name, phone, email, time) VALUES (?, ?, ?, ?, ?)`);
        stmt.run(userId, name, phone, email, time, function(err) {
            if (err) {
                return res.status(500).send("Ошибка записи в базу");
            }
            
            // Удаляем использованный код из памяти
            delete verificationCodes[userId];

            // Шлем финальное подтверждение в ТГ
            bot.sendMessage(userId, `🔥 Успешно! Вы записаны на стрижку на ${time}. Ждем вас!`);
            
            // Здесь в будущем добавим отправку чека на почту через Nodemailer
            
            res.sendStatus(200);
        });
        stmt.finalize();
    } else {
        // Код не совпал
        res.status(400).send("Неверный код");
    }
});

app.listen(PORT, () => {
    console.log(`Сервер запущен на порту ${PORT}`);
});
