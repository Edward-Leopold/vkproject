// web/src/app/layout.js
import './globals.css';

export const metadata = {
  title: 'Квиз Веб-Приложение',
  description: 'Синхронные квизы для студентов в реальном времени',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}