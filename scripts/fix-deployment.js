
/**
 * Этот скрипт исправляет структуру директорий для деплоя
 * Запустите его перед деплоем: node scripts/fix-deployment.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

console.log('Исправление структуры директорий для деплоя...');

// Определяем пути
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const sourceDir = path.resolve(process.cwd(), 'dist', 'public');
const targetDir = path.resolve(process.cwd(), 'server', 'public');

// Функция для рекурсивного копирования директорий
function copyDirSync(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// Проверяем существование исходной директории
if (!fs.existsSync(sourceDir)) {
  console.error(`Исходная директория не найдена: ${sourceDir}`);
  console.error('Сначала выполните сборку проекта с помощью npm run build');
  process.exit(1);
}

// Копируем файлы
console.log(`Копирование файлов из ${sourceDir} в ${targetDir}...`);
copyDirSync(sourceDir, targetDir);

console.log('Готово! Структура директорий исправлена для деплоя.');
