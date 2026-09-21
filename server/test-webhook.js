import axios from 'axios';

// Функция для тестирования webhook
async function testWebhook() {
  try {
    // Эмулируем webhook событие payment.succeeded от YooKassa с Пополнение баланса в описании
    const webhookData = {
      status: "succeeded",
      id: "test_payment_" + Date.now(),
      description: "Пополнение баланса через YooKassa",
      amount: {
        value: 100.00,
        currency: "RUB"
      },
      metadata: {
        userId: "123456789",
        type: "deposit"
      }
    };

    console.log('Отправляем тестовый webhook с событием payment.succeeded...');

    // Отправляем запрос на локальный сервер - используем путь /yookassa вместо /api/yookassa
    const response = await axios.post('http://localhost:5000/yookassa', webhookData);
    
    console.log('Ответ сервера:', response.status, response.data);
    console.log('Webhook успешно протестирован!');
  } catch (error) {
    console.error('Ошибка при тестировании webhook:', error.message);
    if (error.response) {
      console.error('Детали ошибки:', error.response.status, error.response.data);
    }
  }
}

// Запускаем тест
testWebhook();