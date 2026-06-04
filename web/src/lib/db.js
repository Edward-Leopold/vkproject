// web/src/lib/db.js
import pg from 'pg';

// Создаем пул подключений. 
// Next.js автоматически возьмет строку DATABASE_URL из переменных окружения Docker.
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

export const db = {
  // Простой хелпер для выполнения SQL-запросов
  query: async (text, params) => {
    const start = Date.now();
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    console.log('Выполнен запрос:', { text, duration, rows: res.rowCount });
    return res;
  },
};