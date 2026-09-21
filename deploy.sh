#!/bin/bash

# Сборка проекта
npm run build

# Исправление структуры директорий для деплоя
node scripts/fix-deployment.js

echo "Сборка и исправление завершены. Проект готов к деплою."