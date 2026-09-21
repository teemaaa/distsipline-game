import { useState, useEffect, useCallback, useRef } from 'react';
import { useUser } from '@/contexts/UserContext';

type WebSocketMessage = {
  type: string;
  [key: string]: any;
};

type WebSocketState = {
  connected: boolean;
  messages: WebSocketMessage[];
};

interface UseWebSocketOptions {
  onMessage?: (message: WebSocketMessage) => void;
  reconnectAttempts?: number;
  reconnectInterval?: number;
}

const defaultOptions: UseWebSocketOptions = {
  reconnectAttempts: 5,
  reconnectInterval: 3000,
};

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const { user } = useUser();
  const mergedOptions = { ...defaultOptions, ...options };
  
  const [state, setState] = useState<WebSocketState>({
    connected: false,
    messages: [],
  });
  
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const reconnectIntervalRef = useRef<NodeJS.Timeout | null>(null);
  
  // Создание WebSocket соединения
  const connect = useCallback(() => {
    if (!user?.telegram_id) return;
    
    // Закрываем предыдущее соединение, если оно существует
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.close();
    }
    
    // Создаем новое соединение
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;
    
    socket.onopen = () => {
      setState(prev => ({ ...prev, connected: true }));
      reconnectAttemptsRef.current = 0;
      
      // Отправляем идентификационное сообщение после открытия соединения
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ 
          type: 'identify', 
          telegramId: user.telegram_id 
        }));
      }
    };
    
    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as WebSocketMessage;
        
        // Добавляем сообщение в состояние
        setState(prev => ({
          ...prev,
          messages: [...prev.messages, message],
        }));
        
        // Вызываем пользовательский обработчик сообщений, если он предоставлен
        if (mergedOptions.onMessage) {
          mergedOptions.onMessage(message);
        }
      } catch (error) {
        console.error('Ошибка при обработке сообщения WebSocket:', error);
      }
    };
    
    socket.onclose = (event) => {
      setState(prev => ({ ...prev, connected: false }));
      
      // Пытаемся переподключиться, если это не было явное закрытие
      if (!event.wasClean && reconnectAttemptsRef.current < (mergedOptions.reconnectAttempts || 0)) {
        reconnectAttemptsRef.current += 1;
        reconnectIntervalRef.current = setTimeout(() => {
          connect();
        }, mergedOptions.reconnectInterval);
      }
    };
    
    socket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
  }, [user?.telegram_id, mergedOptions]);
  
  // Отправка сообщения
  const sendMessage = useCallback((message: WebSocketMessage) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(message));
      return true;
    }
    return false;
  }, []);
  
  // Закрытие соединения
  const disconnect = useCallback(() => {
    if (reconnectIntervalRef.current) {
      clearTimeout(reconnectIntervalRef.current);
      reconnectIntervalRef.current = null;
    }
    
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
    
    setState(prev => ({ ...prev, connected: false }));
  }, []);
  
  // Устанавливаем соединение при монтировании и наличии пользователя
  useEffect(() => {
    if (user?.telegram_id) {
      connect();
    }
    
    // Закрываем соединение при размонтировании
    return () => {
      disconnect();
    };
  }, [user?.telegram_id, connect, disconnect]);
  
  return {
    connected: state.connected,
    messages: state.messages,
    sendMessage,
    connect,
    disconnect,
  };
}