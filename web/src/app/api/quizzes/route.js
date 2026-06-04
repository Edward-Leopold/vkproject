// web/src/app/api/quizzes/route.js
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

// Получение списка квизов
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const creatorId = searchParams.get('creatorId');

    let result;
    if (creatorId) {
      result = await db.query('SELECT * FROM quizzes WHERE creator_id = $1 ORDER BY id DESC', [creatorId]);
    } else {
      result = await db.query('SELECT * FROM quizzes ORDER BY id DESC');
    }

    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Ошибка получения квизов:', error);
    return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 });
  }
}

// Создание квиза с вопросами (транзакция)
export async function POST(request) {
  try {
    const { title, creatorId, questions } = await request.json();

    if (!title || !creatorId || !questions || questions.length === 0) {
      return NextResponse.json({ error: 'Некорректные данные квиза' }, { status: 400 });
    }

    // Создаем квиз в таблице quizzes
    const quizResult = await db.query(
      'INSERT INTO quizzes (title, creator_id) VALUES ($1, $2) RETURNING *',
      [title, creatorId]
    );
    const newQuiz = quizResult.rows[0];

    // Записываем каждый вопрос
    for (const q of questions) {
      await db.query(
        `INSERT INTO questions (quiz_id, text, type, options, correct_answers, duration, points) 
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7)`,
        [
          newQuiz.id,
          q.text,
          q.type,
          JSON.stringify(q.options),          // Массив вариантов пишем в JSONB
          JSON.stringify(q.correctAnswers),   // Массив ответов пишем в JSONB
          q.duration || 15,
          q.points || 10
        ]
      );
    }

    return NextResponse.json({ message: 'Квиз успешно создан', quizId: newQuiz.id }, { status: 201 });
  } catch (error) {
    console.error('Ошибка создания квиза:', error);
    return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 });
  }
}