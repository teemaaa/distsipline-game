import {User} from "@shared/schema.ts";

export function getStartForClientDay (user: User) {
    // Получаем текущее время на сервере
    const serverTime = new Date();
    // Получаем смещение часового пояса сервера (в минутах)
        const serverOffset = serverTime.getTimezoneOffset();
    // Получаем смещение часового пояса клиента (в минутах). По умолчанию мск
        const clientOffset = user.timezone_offset || -180;
    // Вычисляем разницу в часах между сервером и клиентом
    const offsetDifference = (clientOffset - serverOffset) / 60;
    // Получаем текущий день клиента
    const client_day = new Date(serverTime.getTime() - (offsetDifference * 60 * 60 * 1000));
    // Создаем дату начала этого дня на сервере
        const serverToday = new Date(client_day);
        serverToday.setHours(0, 0, 0, 0);
    // Определяем с учётом смещения время начала этого дня у клиента
        return new Date(serverToday.getTime() + (offsetDifference * 60 * 60 * 1000));
}
