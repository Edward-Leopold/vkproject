// web/src/app/page.js
"use client";

import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';

let socket;

export default function Home() {
  const [user, setUser] = useState(null);
  
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [roleInput, setRoleInput] = useState('participant');
  const [isRegistering, setIsRegistering] = useState(false);

  const [screen, setScreen] = useState('auth');
  const [quizzes, setQuizzes] = useState([]);
  
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [questions, setQuestions] = useState([]);

  const [roomCode, setRoomCode] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [quizTitle, setQuizTitle] = useState('');
  const [participants, setParticipants] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [timer, setTimer] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [selectedAnswers, setSelectedAnswers] = useState([]);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [leaderboard, setLeaderboard] = useState([]);

  const [revealPhase, setRevealPhase] = useState(false);
  const [correctAnswersList, setCorrectAnswersList] = useState([]);

  useEffect(() => {
    socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:3001');

    socket.on('room_created', ({ roomCode, quizTitle }) => {
      setRoomCode(roomCode);
      setQuizTitle(quizTitle);
      setScreen('lobby');
    });

    socket.on('joined_room', ({ roomCode, quizTitle }) => {
      setRoomCode(roomCode);
      setQuizTitle(quizTitle);
      setScreen('lobby');
    });

    socket.on('players_updated', (playersList) => {
      setParticipants(playersList);
    });

    socket.on('show_question', (question) => {
      setCurrentQuestion(question);
      setTimer(question.duration);
      setHasAnswered(false);
      setRevealPhase(false);
      setCorrectAnswersList([]);
      setSelectedAnswer('');
      setSelectedAnswers([]);
      setScreen('play');
    });

    socket.on('timer_tick', ({ timer }) => {
      setTimer(timer);
    });

    socket.on('reveal_answer', ({ correctAnswers }) => {
      setRevealPhase(true);
      setCorrectAnswersList(correctAnswers);
    });

    socket.on('game_over', (results) => {
      setLeaderboard(results);
      setScreen('results');
    });

    socket.on('error_msg', (msg) => {
      alert(msg);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const fetchQuizzes = async (userId) => {
    try {
      const res = await fetch(`/api/quizzes?creatorId=${userId}`);
      if (res.ok) {
        const data = await res.json();
        setQuizzes(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    const endpoint = isRegistering ? '/api/auth/register' : '/api/auth/login';
    const payload = isRegistering 
      ? { username: usernameInput, password: passwordInput, role: roleInput }
      : { username: usernameInput, password: passwordInput };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.ok) {
        setUser(data);
        if (data.role === 'organizer') {
          fetchQuizzes(data.id);
        }
        setScreen('dashboard');
      } else {
        alert(data.error || 'Ошибка запроса');
      }
    } catch (err) {
      alert('Ошибка подключения к API');
    }
  };

  const handleLogout = () => {
    setUser(null);
    setScreen('auth');
    setUsernameInput('');
    setPasswordInput('');
  };

  const startNewQuiz = () => {
    setNewQuizTitle('');
    setQuestions([
      {
        text: '',
        type: 'single',
        options: ['', ''],
        correctAnswers: [],
        duration: 15,
        points: 10,
      }
    ]);
    setScreen('creator');
  };

  const addQuestionToQuiz = () => {
    setQuestions([
      ...questions,
      {
        text: '',
        type: 'single',
        options: ['', ''],
        correctAnswers: [],
        duration: 15,
        points: 10,
      }
    ]);
  };

  const handleAddOption = (qIdx) => {
    const updated = [...questions];
    if (updated[qIdx].options.length >= 12) return;
    updated[qIdx].options.push('');
    setQuestions(updated);
  };

  const handleRemoveOption = (qIdx, oIdx) => {
    const updated = [...questions];
    if (updated[qIdx].options.length <= 2) return;
    const removedVal = updated[qIdx].options[oIdx];
    updated[qIdx].options.splice(oIdx, 1);
    updated[qIdx].correctAnswers = updated[qIdx].correctAnswers.filter(a => a !== removedVal);
    setQuestions(updated);
  };

  const saveQuiz = async () => {
    if (!newQuizTitle.trim()) return alert('Введите название квиза');
    
    for (const q of questions) {
      if (!q.text.trim()) return alert('Заполните текст всех вопросов');
      q.options = q.options.map(o => o.trim()).filter(Boolean);
      if (q.options.length < 2) return alert('Каждый вопрос должен иметь минимум 2 заполненных варианта ответа');
      if (q.correctAnswers.length === 0) return alert('У каждого вопроса должен быть выбран правильный ответ');
    }

    try {
      const res = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newQuizTitle,
          creatorId: user.id,
          questions
        })
      });

      if (res.ok) {
        fetchQuizzes(user.id);
        setScreen('dashboard');
      } else {
        const data = await res.json();
        alert(data.error);
      }
    } catch (err) {
      alert('Ошибка при сохранении');
    }
  };

  const handleStartRoom = (quizId) => {
    socket.emit('create_room', { quizId });
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    if (!roomCodeInput.trim()) return;
    socket.emit('join_room', { roomCode: roomCodeInput.trim(), username: user.username });
  };

  const handleStartGame = () => {
    socket.emit('start_game', { roomCode });
  };

  const handleSubmitAnswer = () => {
    const finalAnswer = currentQuestion.type === 'single' ? selectedAnswer : selectedAnswers;
    socket.emit('submit_answer', { roomCode, answer: finalAnswer });
    setHasAnswered(true);
  };

  const toggleMultiSelect = (option) => {
    if (selectedAnswers.includes(option)) {
      setSelectedAnswers(selectedAnswers.filter(a => a !== option));
    } else {
      setSelectedAnswers([...selectedAnswers, option]);
    }
  };

  const isMyAnswerCorrect = () => {
    if (currentQuestion.type === 'single') {
      return correctAnswersList.includes(selectedAnswer);
    } else {
      return selectedAnswers.length === correctAnswersList.length &&
             selectedAnswers.every(v => correctAnswersList.includes(v));
    }
  };

  return (
    <div className="container">
      <header>
        <h1>Студенческий квиз</h1>
        {user && (
          <div className="user-badge">
            <span><strong>{user.username}</strong> ({user.role === 'organizer' ? 'Организатор' : 'Участник'})</span>
            <button onClick={handleLogout} className="secondary-btn">Выйти</button>
          </div>
        )}
      </header>

      {screen === 'auth' && (
        <div className="card">
          <h2>{isRegistering ? 'Регистрация аккаунта' : 'Вход в систему'}</h2>
          <form onSubmit={handleAuth}>
            <label>Имя пользователя</label>
            <input 
              type="text" 
              value={usernameInput} 
              onChange={e => setUsernameInput(e.target.value)} 
              required 
              placeholder="Введите имя пользователя"
            />
            
            <label>Пароль</label>
            <input 
              type="password" 
              value={passwordInput} 
              onChange={e => setPasswordInput(e.target.value)} 
              required 
              placeholder="Введите пароль"
            />

            {isRegistering && (
              <>
                <label>Ваша роль</label>
                <select value={roleInput} onChange={e => setRoleInput(e.target.value)}>
                  <option value="participant">Участник</option>
                  <option value="organizer">Организатор</option>
                </select>
              </>
            )}

            <button type="submit">{isRegistering ? 'Зарегистрироваться' : 'Войти'}</button>
          </form>
          <div className="text-center" style={{ marginTop: '15px' }}>
            <span 
              onClick={() => setIsRegistering(!isRegistering)} 
              style={{ color: 'var(--primary)', cursor: 'pointer', textDecoration: 'underline' }}
            >
              {isRegistering ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться'}
            </span>
          </div>
        </div>
      )}

      {screen === 'dashboard' && user && (
        <div className="card">
          <h2>Личный кабинет</h2>
          
          {user.role === 'organizer' ? (
            <div>
              <button onClick={startNewQuiz} style={{ marginBottom: '20px' }}>Создать квиз</button>
              <h3>Ваши сохраненные квизы:</h3>
              {quizzes.length === 0 ? (
                <p>Список сохраненных квизов пуст.</p>
              ) : (
                quizzes.map(q => (
                  <div key={q.id} className="leaderboard-item" style={{ alignItems: 'center' }}>
                    <span>{q.title}</span>
                    <button onClick={() => handleStartRoom(q.id)} style={{ width: 'auto' }}>Запустить лобби</button>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div>
              <h3>Вход в активную игру</h3>
              <form onSubmit={handleJoinRoom}>
                <label>Код комнаты</label>
                <input 
                  type="text" 
                  value={roomCodeInput} 
                  onChange={e => setRoomCodeInput(e.target.value)} 
                  placeholder="Введите 6-значный код комнаты"
                  maxLength={6}
                  required 
                />
                <button type="submit">Присоединиться</button>
              </form>
            </div>
          )}
        </div>
      )}

      {screen === 'creator' && (
        <div className="card">
          <h2>Создание нового квиза</h2>
          <label>Название квиза</label>
          <input 
            type="text" 
            value={newQuizTitle} 
            onChange={e => setNewQuizTitle(e.target.value)} 
            placeholder="Введите название квиза" 
          />

          <h3>Вопросы квиза:</h3>
          {questions.map((q, qIdx) => (
            <div key={qIdx} className="question-block">
              <h4>Вопрос #{qIdx + 1}</h4>
              <input 
                type="text" 
                value={q.text} 
                onChange={e => {
                  const updated = [...questions];
                  updated[qIdx].text = e.target.value;
                  setQuestions(updated);
                }}
                placeholder="Текст вопроса" 
              />

              <label>Тип вопроса</label>
              <select 
                value={q.type} 
                onChange={e => {
                  const updated = [...questions];
                  updated[qIdx].type = e.target.value;
                  updated[qIdx].correctAnswers = [];
                  setQuestions(updated);
                }}
              >
                <option value="single">Одиночный выбор (один верный ответ)</option>
                <option value="multiple">Множественный выбор (несколько верных ответов)</option>
              </select>

              <label>Варианты ответов (минимум 2, максимум 12)</label>
              {q.options.map((opt, oIdx) => (
                <div key={oIdx} style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '8px' }}>
                  <input 
                    type="text" 
                    value={opt} 
                    onChange={e => {
                      const updated = [...questions];
                      updated[qIdx].options[oIdx] = e.target.value;
                      setQuestions(updated);
                    }}
                    placeholder={`Вариант ${oIdx + 1}`}
                    style={{ margin: 0 }}
                  />
                  <input 
                    type={q.type === 'single' ? 'radio' : 'checkbox'} 
                    name={`correct-${qIdx}`}
                    checked={q.correctAnswers.includes(opt) && opt !== ''}
                    onChange={() => {
                      const updated = [...questions];
                      const val = updated[qIdx].options[oIdx];
                      if (!val) return alert('Заполните текст варианта ответа');

                      if (q.type === 'single') {
                        updated[qIdx].correctAnswers = [val];
                      } else {
                        if (updated[qIdx].correctAnswers.includes(val)) {
                          updated[qIdx].correctAnswers = updated[qIdx].correctAnswers.filter(a => a !== val);
                        } else {
                          updated[qIdx].correctAnswers.push(val);
                        }
                      }
                      setQuestions(updated);
                    }}
                  />
                  <span>Верный</span>

                  {/* Кнопка удаления варианта */}
                  {q.options.length > 2 && (
                    <span 
                      onClick={() => handleRemoveOption(qIdx, oIdx)}
                      style={{ color: 'var(--danger)', cursor: 'pointer', marginLeft: '10px', fontSize: '0.9rem', fontWeight: 'bold' }}
                    >
                      Удалить
                    </span>
                  )}
                </div>
              ))}

              {/* Кнопка добавления варианта */}
              {q.options.length < 12 && (
                <button 
                  type="button" 
                  onClick={() => handleAddOption(qIdx)} 
                  className="secondary-btn" 
                  style={{ width: 'auto', padding: '6px 12px', fontSize: '0.85rem', marginTop: '10px' }}
                >
                  Добавить вариант
                </button>
              )}
            </div>
          ))}

          <button onClick={addQuestionToQuiz} className="secondary-btn" style={{ marginBottom: '15px' }}>
            Добавить вопрос
          </button>
          
          <div style={{ display: 'flex', gap: '15px' }}>
            <button onClick={saveQuiz}>Сохранить квиз</button>
            <button onClick={() => setScreen('dashboard')} className="secondary-btn">Отмена</button>
          </div>
        </div>
      )}

      {screen === 'lobby' && (
        <div className="card text-center">
          <h2>Код для входа:</h2>
          <div className="room-code">{roomCode}</div>
          <h3>Квиз: {quizTitle}</h3>
          
          <div className="participants-box">
            <h4>Подключенные участники ({participants.length}):</h4>
            {participants.length === 0 ? (
              <p>Ожидание подключения участников...</p>
            ) : (
              <ul>
                {participants.map((p, idx) => (
                  <li key={idx} style={{ fontSize: '1.2rem', padding: '5px 0' }}>{p.username}</li>
                ))}
              </ul>
            )}
          </div>

          {user.role === 'organizer' ? (
            <button onClick={handleStartGame}>Начать игру (автоматический режим)</button>
          ) : (
            <p style={{ fontStyle: 'italic', color: '#6b7280' }}>Ожидание запуска игры организатором...</p>
          )}
        </div>
      )}

      {screen === 'play' && currentQuestion && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
            <span>Вопрос {currentQuestion.index + 1} из {currentQuestion.total}</span>
            {!revealPhase ? (
              <span className={`timer ${timer < 5 ? 'danger' : ''}`}>Осталось времени: {timer} секунд</span>
            ) : (
              <span style={{ color: 'var(--primary)', fontWeight: 'bold' }}>Демонстрация верных ответов</span>
            )}
          </div>

          <h2 style={{ fontSize: '1.6rem', marginBottom: '25px' }}>{currentQuestion.text}</h2>

          <div className="options-grid">
            {currentQuestion.options.map((option, idx) => {
              const isSelected = currentQuestion.type === 'single'
                ? selectedAnswer === option
                : selectedAnswers.includes(option);

              const isCorrect = correctAnswersList.includes(option);

              let btnClass = "option-btn";
              if (revealPhase) {
                if (isCorrect) {
                  btnClass += " success-reveal";
                } else if (isSelected) {
                  btnClass += " danger-reveal";
                }
              } else if (isSelected) {
                btnClass += " selected";
              }

              return (
                <button
                  key={idx}
                  disabled={hasAnswered || user.role === 'organizer' || revealPhase}
                  onClick={() => {
                    if (currentQuestion.type === 'single') {
                      setSelectedAnswer(option);
                    } else {
                      toggleMultiSelect(option);
                    }
                  }}
                  className={btnClass}
                  style={revealPhase ? {
                    backgroundColor: isCorrect ? 'var(--success)' : (isSelected ? 'var(--danger)' : '#f3f4f6'),
                    color: (isCorrect || isSelected) ? 'white' : 'var(--text)',
                    borderColor: isCorrect ? 'var(--success)' : (isSelected ? 'var(--danger)' : '#e5e7eb'),
                  } : {}}
                >
                  {option}
                </button>
              );
            })}
          </div>

          {user.role === 'participant' && (
            <div style={{ marginTop: '20px', minHeight: '40px' }}>
              {!hasAnswered && !revealPhase && (
                <button 
                  onClick={handleSubmitAnswer}
                  disabled={currentQuestion.type === 'single' ? !selectedAnswer : selectedAnswers.length === 0}
                >
                  Отправить ответ
                </button>
              )}

              {hasAnswered && !revealPhase && (
                <p className="text-center" style={{ color: 'var(--primary)', fontWeight: '600' }}>
                  Ответ принят. Ожидание завершения вопроса другими участниками...
                </p>
              )}

              {revealPhase && (
                <div className="text-center" style={{ fontSize: '1.4rem', fontWeight: 'bold' }}>
                  {isMyAnswerCorrect() ? (
                    <span style={{ color: 'var(--success)' }}>Ответ верный. Получено баллов: 1</span>
                  ) : (
                    <span style={{ color: 'var(--danger)' }}>Ответ неверный. Получено баллов: 0</span>
                  )}
                </div>
              )}
            </div>
          )}

          {user.role === 'organizer' && (
            <div className="text-center" style={{ fontStyle: 'italic', color: '#6b7280' }}>
              {revealPhase ? (
                <p>Демонстрация результатов. Переход к следующему вопросу будет выполнен автоматически.</p>
              ) : (
                <p>Участники отвечают на вопрос. Ожидание завершения таймера...</p>
              )}
            </div>
          )}
        </div>
      )}

      {screen === 'results' && (
        <div className="card text-center">
          <h2>Итоговая таблица результатов:</h2>
          <div style={{ margin: '30px 0' }}>
            {leaderboard.length === 0 ? (
              <p>Участники не отправили ни одного ответа.</p>
            ) : (
              leaderboard.map((player, idx) => (
                <div key={idx} className="leaderboard-item" style={{ fontWeight: idx === 0 ? 'bold' : 'normal' }}>
                  <span>{idx + 1}. {player.username}</span>
                  <span>{player.score} баллов</span>
                </div>
              ))
            )}
          </div>
          <button onClick={() => setScreen('dashboard')}>Вернуться в кабинет</button>
        </div>
      )}
    </div>
  );
}