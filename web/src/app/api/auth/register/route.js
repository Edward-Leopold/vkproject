// web/src/app/api/auth/register/route.js
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { hashPassword } from '@/lib/crypto';

export async function POST(request) {
  try {
    const { username, password, role } = await request.json();

    // 1. Простейшая валидация входящих данных
    if (!username || !password || !role) {
      return NextResponse.json({ error: 'Заполните все поля' }, { status: 400 });
    }
    if (username.length < 3) {
      return NextResponse.json({ error: 'Имя пользователя слишком короткое' }, { status: 400 });
    }

    // 2. Проверяем, нет ли уже пользователя с таким именем
    const checkUser = await db.query('SELECT id FROM users WHERE username = $1', [username]);
    if (checkUser.rows.length > 0) {
      return NextResponse.json({ error: 'Пользователь с таким именем уже существует' }, { status: 400 });
    }

    // 3. Хэшируем пароль и сохраняем пользователя
    const hashedPassword = hashPassword(password);
    const result = await db.query(
      'INSERT INTO users (username, password, role) VALUES ($1, $2, $3) RETURNING id, username, role',
      [username, hashedPassword, role]
    );

    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error('Ошибка регистрации:', error);
    return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 });
  }
}