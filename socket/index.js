// socket/index.js
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import pg from 'pg';

const app = express();
app.use(cors());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

const rooms = {};

function runGameLoop(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;

  room.currentIdx++;

  if (room.currentIdx >= room.questions.length) {
    room.status = 'finished';
    const leaderboard = Object.values(room.participants).sort((a, b) => b.score - a.score);
    
    io.to(roomCode).emit('game_over', leaderboard);
    
    leaderboard.forEach(async (player) => {
      try {
        const userRes = await pool.query('SELECT id FROM users WHERE username = $1', [player.username]);
        if (userRes.rows.length > 0) {
          await pool.query(
            'INSERT INTO quiz_history (user_id, quiz_id, score) VALUES ($1, $2, $3)',
            [userRes.rows[0].id, room.quizId, player.score]
          );
        }
      } catch (e) {
        console.error('Ошибка записи истории:', e);
      }
    });

    delete rooms[roomCode];
    return;
  }

  for (const id in room.participants) {
    room.participants[id].answered = false;
    room.participants[id].lastChoice = null;
  }

  room.status = 'active';
  const q = room.questions[room.currentIdx];
  room.timer = q.duration;

  io.to(roomCode).emit('show_question', {
    id: q.id,
    text: q.text,
    type: q.type,
    options: q.options,
    duration: q.duration,
    index: room.currentIdx,
    total: room.questions.length
  });

  if (room.intervalId) clearInterval(room.intervalId);
  
  room.intervalId = setInterval(() => {
    room.timer--;
    io.to(roomCode).emit('timer_tick', { timer: room.timer });

    if (room.timer <= 0) {
      clearInterval(room.intervalId);
      endQuestion(roomCode);
    }
  }, 1000);
}

function endQuestion(roomCode) {
  const room = rooms[roomCode];
  if (!room || room.status !== 'active') return;

  if (room.intervalId) {
    clearInterval(room.intervalId);
    room.intervalId = null;
  }

  room.status = 'reveal';
  const q = room.questions[room.currentIdx];

  io.to(roomCode).emit('reveal_answer', {
    correctAnswers: q.correct_answers
  });

  setTimeout(() => {
    runGameLoop(roomCode);
  }, 4000);
}

io.on('connection', (socket) => {
  console.log(`Подключился клиент: ${socket.id}`);

  socket.on('create_room', async ({ quizId }) => {
    try {
      const quizRes = await pool.query('SELECT * FROM quizzes WHERE id = $1', [quizId]);
      const questionsRes = await pool.query('SELECT * FROM questions WHERE quiz_id = $1 ORDER BY id ASC', [quizId]);

      if (quizRes.rows.length === 0) {
        socket.emit('error_msg', 'Квиз не найден');
        return;
      }

      const roomCode = Math.floor(100000 + Math.random() * 900000).toString();

      rooms[roomCode] = {
        quizTitle: quizRes.rows[0].title,
        quizId: quizId,
        questions: questionsRes.rows,
        status: 'waiting',
        currentIdx: -1,
        participants: {},
        timer: 0,
        intervalId: null
      };

      socket.join(roomCode);
      socket.emit('room_created', { roomCode, quizTitle: quizRes.rows[0].title });
    } catch (err) {
      console.error(err);
      socket.emit('error_msg', 'Ошибка при создании комнаты');
    }
  });

  socket.on('join_room', ({ roomCode, username }) => {
    const room = rooms[roomCode];
    if (!room) return socket.emit('error_msg', 'Комната не найдена');
    if (room.status !== 'waiting') return socket.emit('error_msg', 'Игра уже идет');

    socket.join(roomCode);
    room.participants[socket.id] = { username, score: 0, answered: false, lastChoice: null };

    io.to(roomCode).emit('players_updated', Object.values(room.participants));
    socket.emit('joined_room', { roomCode, quizTitle: room.quizTitle });
  });

  socket.on('start_game', ({ roomCode }) => {
    const room = rooms[roomCode];
    if (!room || room.status !== 'waiting') return;
    runGameLoop(roomCode);
  });

  socket.on('submit_answer', ({ roomCode, answer }) => {
    const room = rooms[roomCode];
    if (!room || room.status !== 'active') return;

    const player = room.participants[socket.id];
    if (!player || player.answered) return;

    player.answered = true;
    player.lastChoice = answer;

    const q = room.questions[room.currentIdx];
    let isCorrect = false;
    const correct = q.correct_answers;

    if (q.type === 'single') {
      isCorrect = correct.includes(answer);
    } else if (q.type === 'multiple') {
      isCorrect = Array.isArray(answer) && 
                  answer.length === correct.length && 
                  answer.every(v => correct.includes(v));
    }

    if (isCorrect) {
      player.score += 1; 
    }

  });

  socket.on('disconnect', () => {
    for (const code in rooms) {
      const room = rooms[code];
      if (room.participants[socket.id]) {
        delete room.participants[socket.id];
        io.to(code).emit('players_updated', Object.values(room.participants));
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => console.log(`WebSocket сервер запущен на порту ${PORT}`));