import { WebSocket } from 'ws';

// Хранилище подключений пользователей
const connections = new Map<string, WebSocket[]>();

/**
 * Регистрирует новое WebSocket подключение для пользователя
 */
export function registerUserConnection(telegramId: string, ws: WebSocket): void {
  if (!connections.has(telegramId)) {
    connections.set(telegramId, []);
  }
  const userConnections = connections.get(telegramId);
  if (userConnections) {
    userConnections.push(ws);
  }
}

/**
 * Удаляет WebSocket подключение пользователя
 */
export function removeUserConnection(telegramId: string, ws: WebSocket): void {
  const userConnections = connections.get(telegramId) || [];
  const index = userConnections.indexOf(ws);
  
  if (index !== -1) {
    userConnections.splice(index, 1);
  }
  
  // Если у пользователя больше нет подключений, удаляем запись
  if (userConnections.length === 0) {
    connections.delete(telegramId);
  }
}

/**
 * Отправляет уведомление пользователю через WebSocket
 */
export function notifyUser(telegramId: string, data: any): void {
  const userConnections = connections.get(telegramId) || [];
  
  userConnections.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  });
}

/**
 * Возвращает все WebSocket подключения
 */
export function getAllConnections(): Map<string, WebSocket[]> {
  return connections;
}