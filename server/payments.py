import uuid
import requests
import dataclasses
from dataclasses import dataclass, field
import datetime
import aiohttp
import logging
import asyncio
import time
import glob

from telebot import types
from telebot.async_telebot import AsyncTeleBot
from telebot.asyncio_helper import ApiTelegramException
from telebot.types import InlineKeyboardMarkup, InlineKeyboardButton
from telebot.types import InputMediaPhoto
from telebot.types import Message, CallbackQuery

from models.app import App
from utils.structures import UserData

from routes.texts import SUPPORT_TG_USERNAME

logger = logging.getLogger("payments")


PREMIUM_PRICE_IN_RUB = 980 + 190 
PREMIUM_SUBSCRIPTION_PRICE_IN_RUB = PREMIUM_PRICE_IN_RUB - 90 - 190
PRICE_IN_RUB = 3600

OUT_OF_FREE_GENERATIONS = """
🥳 Вау, вы успели наговорить сумарно {mins} минут. Здорово! Таким темпом можно улучшить разговорный навык в 7 раз быстрее!

⏳ У тебя закончился дневной запас сообщений! Возвращайся завтра или получи Premium подписку всего за {PRICE_IN_RUB} р/мес.

🎁 Если ты оплатишь подписку сегодня, то она будет стоить тебе всего {PREMIUM_PRICE_IN_RUB} рублей, вместо {PRICE_IN_RUB}! Дешевле, чем дорогой репетитор. Предложение действует до конца дня. 

С подпиской у тебя появится:
✅ Безлимитная ежедневная практика английского
✅ Тренировка произношения 🎤
✅ Соревнования с другими в еженедельном марафоне /rating
✅ Возможность вести длительные диалоги (100 🎙 минут в день)
"""

MIN_FOR_SUB = 5
SUB_FOR_FREE_GENERATIONS = """Подпишись на @{channel_name} - добавим тебе бесплатно 5 🎙 минуты в день!
"""
CONGRATS_ON_PURCHASE = """Поздравляем с приобретением Premium!
✅ Общение с ботом на английском со 100 🎙 минут / день
Давай, протестируй обновленного бота! 👇
"""
CONGRATS_ON_RENEW = """Premium подписка успешно продлена!
✅ Общение с ботом на английском со 100 🎙 минут / день
Попробуй отправить фотографию! 👇
"""

MANUAL_PREMIUM_PAYMENT_REQUEST = """Привет! Чтобы продолжить пользоваться Premium оплатите подписку на следующий месяц.

Напомним, Premium подписка включает в себя 100 🎙 минут / день

Если не продлить подписку - вы будете возвращены на Free план, а дневной лимит опять вернется к 10 🎙 минутам в день.
"""
MANUAL_PREMIUM_PAYMENT_REQUEST_STEP_4 = """Premium подписка:
✅ 100 🎙 минут / день
"""
MANUAL_PREMIUM_PAYMENT_REQUEST_STEP_5 = """Premium подписка:
✅ 100 🎙 минут / день
"""
PREMIUM_WAS_NOT_PAYED_FOR = """Premium подписка не была оплачена.

Ваша подписка: Free
Дневной лимит: 10 🎙 минут / день
"""

PREMIUM_WAS_NOT_PAYED_FOR_LAST_WARNING = """Напоминаем, сегодня последний день когда вы можете продлить Premium. Если этого не сделать в следующие 24 часа, вы будете возвращены на Free план, а дневной лимит опять вернется к 5 🎙 минутам в день. Сохраните свой прогресс! 🤗
"""


async def yookassa_create_premium_payment(user_id: int, message_id: int,
                                        save_payment_method: bool = True,
                                        price_in_rub = PREMIUM_PRICE_IN_RUB,
                                        product: str = 'premium', 
                                        custom_data: dict = {}):


    # save_payment_method = False # remove this line when we have yookassa autopayments enabled
    user = await App().Dao.user.find_by_user_id(user_id)
    try:
        async with App().Managers.session_manager.yookassa.post(
            '/v3/payments',
            headers={
                "Idempotence-Key": str(uuid.uuid4()),
            },
            auth=aiohttp.BasicAuth(
                App()["config"]["bot"]["payments"]["shop_id"],
                App()["config"]["bot"]["payments"]["secret_key"]
            ),
            json={
                "amount": {
                    "value": price_in_rub,
                    "currency": "RUB"
                },
                "confirmation": {
                    "type": "redirect",
                    "return_url": App()["config"]["bot"]["url"]
                },
                # "payment_method_data": {
                #     "type": "bank_card"
                # },
                "receipt": {
                    "customer": {
                        "email": user.get("email", App()["config"]["bot"]["payments"]["default_email"])
                    },
                    "items": [
                        {
                            "description": f"Оплата подписки telegram бота @{App()['config']['bot']['name']}",
                            "amount": {
                                "value": price_in_rub,
                                "currency": "RUB"
                            },
                            "vat_code": 1,
                            "quantity": 1
                        }
                    ]
                },
                "capture": True,
                "save_payment_method": save_payment_method, 
                "description": f"Оплата подписки telegram бота @{App()['config']['bot']['name']}",
                "metadata": {
                    "user_id": user_id,
                    "autoextend": False,
                    "product": product,
                    **custom_data,
                    "message_id": message_id,
                    "bot": App()["config"]["bot"]["name"]
                }
            }
        ) as resp:
            resp_json: dict = await resp.json()
            
    except aiohttp.ClientResponseError:
        logger.error(await resp.text())
        return
 
    return resp_json


async def get_premium_markup(user_id: int, message_id: int):
    resp_json = await yookassa_create_premium_payment(user_id, message_id, save_payment_method=False)
    url = resp_json['confirmation']['confirmation_url']

    if App()["config"]["bot"]["yookassa_polling"]:
        asyncio.create_task(check_payments_polling(resp_json["id"]))

    premium_markup = InlineKeyboardMarkup()
    premium_markup.add(
        types.InlineKeyboardButton(f"Разовый Premium ({PREMIUM_PRICE_IN_RUB}р) на 30 дней", url=url)
    )

    resp_json = await yookassa_create_premium_payment(user_id, message_id, 
                                                      price_in_rub=PREMIUM_SUBSCRIPTION_PRICE_IN_RUB, save_payment_method=True)

    url = resp_json['confirmation']['confirmation_url']

    premium_markup.add(
        types.InlineKeyboardButton(f"Ежемесячная Premium подписка ({PREMIUM_SUBSCRIPTION_PRICE_IN_RUB}р/мес)", url=url)
    )

    return premium_markup


async def check_payments_webhook(yookassa_event):
    try:
        async with App().Managers.session_manager.yookassa.get(
            f'/v3/payments/{yookassa_event["id"]}',
            auth=aiohttp.BasicAuth(
                App()["config"]["bot"]["payments"]["shop_id"],
                App()["config"]["bot"]["payments"]["secret_key"]
            )
        ) as resp:
            resp_json: dict = await resp.json()
            if resp_json["status"] in ['succeeded', 'canceled']:
                await check_payments(resp_json)
    except aiohttp.ClientResponseError as e:
        logger.error(await resp.text())
        raise e


async def check_payments(yookassa_event):
    # print('yookassa_event', yookassa_event)
    resp_json = yookassa_event
    status = resp_json["status"]
    amount = resp_json["amount"]['value']
    # amount = resp_json["amount"]["value"]
    user_id = int(resp_json["metadata"]["user_id"])
    data = await App().Dao.user.find_by_user_id(user_id)
    user = UserData(**data)

    total_listeaning = await App().Dao.user.get_talk_time(user_id, interval="total", role='assistant')
    total_speaking = await App().Dao.user.get_talk_time(user_id, interval="total", role='user')

    # save payment details regardless of the status

    enable_autoextend_premium = resp_json["metadata"].get('enable_autoextend_using_premium', None) 
    enable_autoextend_premium = True if enable_autoextend_premium == 'true' else False
    # print('enable_autoextend_premium', enable_autoextend_premium)
    # if resp_json["payment_method"].get("saved", False)

    try: 
        res = await App().Bot.get_chat_member(user_id, user_id)
        username = res.user.username
    except Exception as e:
        print('payments', e)
        username = 'None'

    payment_method_str = resp_json.get("payment_method", None)
    text2admins = f'Статус {status} платежа на {amount} руб. payment_method {payment_method_str} username: @{username} . total_listeaning : {total_listeaning} total_speaking: {total_speaking}'

    # прошла оплата на 1 рубль для продления подписки, если платеж был картой с сохранением платежа
    if resp_json.get("payment_method", {}).get("saved", False) and enable_autoextend_premium:
        print('Успешно прошла оплата на 1 рубль для продления подписки')

        await App().Dao.user.update({"user_id": user_id,
                                    "preferences" : {
                                        **user.preferences, 'sub_autoextend' : True
                                        }, 
                                     "payments_data": {
                                        "payment_id": resp_json["payment_method"]["id"]
                                     }
                                    })

                                    

    if resp_json.get("payment_method", {}).get("saved", False) and user.preferences["sub_autoextend"]:
        await App().Dao.user.update({"user_id": user_id,
                                     "payments_data": {
                                        "payment_id": resp_json["payment_method"]["id"]
                                     }
                                    })
    # if [status successful] and [this is a new payment] - save this payment in the db
    if status == "succeeded" and not await App().Dao.payments.find_by_payment_id(resp_json["id"]):
        amount = resp_json["amount"]["value"]
        await App().Dao.payments.create({"user_id": user_id,
                                         "total_amount": float(amount),
                                         "payment_id": resp_json["id"],
                                         "created_at": iso_to_datetime(resp_json["created_at"]),
                                         "product": resp_json["metadata"]["product"],
                                         "message_id": resp_json["metadata"].get("message_id", None)
                                         })

        txt = f"Платёж зачислен!\nСумма: {amount}₽"
        try:
            message_id = int(resp_json["metadata"]["message_id"])
            await App().Bot.edit_message_caption(txt, user_id, message_id)

        except (ApiTelegramException, KeyError):
            await App().Bot.send_message(chat_id=user_id, text=txt)

        if resp_json["metadata"]["product"] == "premium":
            print('resp_json == premium')
            await switch_to_premium(user_id, App().Bot, renew=(resp_json["metadata"]["autoextend"] == 'true'))
        # elif resp_json["metadata"]["product"] == "messages":
        #     await add_messages(user_id, amount=int(resp_json["metadata"]["amount"]))
    
    elif status == "canceled" and resp_json["cancellation_details"]["reason"] == "insufficient_funds":
        amount = resp_json["amount"]["value"]
        if resp_json["metadata"]["autoextend"] == 'true':
            await App().Bot.send_message(chat_id=user_id, text=f"Произошла ошибка оплаты ({amount}р). Проверьте баланс вашего банковского счета. Следующая попытка списания будет произведена завтра в это же время.")
        else:
            await App().Bot.send_message(chat_id=user_id, text=f"Произошла ошибка оплаты ({amount}р). Проверьте баланс вашего банковского счета и попробуйте снова.")

        text2admins += f'\n\n reason {resp_json["cancellation_details"]["reason"]}'

    elif status == "canceled" and resp_json["cancellation_details"]["reason"] == "expired_on_confirmation":
        amount = resp_json["amount"]["value"]

        await asyncio.sleep(5*60)
        
        txt = f"Произошла ошибка оплаты ({amount}р). Попробуете снова через кнопку /profile ? Служба заботы о клиентах {SUPPORT_TG_USERNAME}. "
        
        if resp_json["metadata"]["product"] == 'premium':
            txt = f"Увидела, что вы не оплатили подписку для общения со мной. Эх! А что если я подарю вам бонус?) Напиши в {SUPPORT_TG_USERNAME} слово 'БОНУС'! " 
        
        if resp_json["metadata"]["product"] == 'autoextend':
            txt = f"Увидела, что вам не удалось активировать подписку для общения со мной. Эх, так я не смогу вас тренировать... А может у вас есть вопрос? Напишите в {SUPPORT_TG_USERNAME}. Как мне стать лучше для вас?"

        # if total_speaking + total_listeaning <= 13:
        #     await App().Bot.send_message(chat_id=user_id, text=txt)

        # text2admins += f'\n\n reason {resp_json["cancellation_details"]["reason"]}'
        return None
        
    # TODO отработать событие refund.succeeded
    
    # отправим сообщения админам
    for admin_id in App()['config']['bot']['administrators']['users']:
        await asyncio.sleep(1)
        try:
            await App().Bot.send_message(chat_id=admin_id, text=text2admins)
        except Exception as e:
            print('admins check', e)
            print('admin blocked msg')
    
    
    return None
   

async def switch_to_premium(user_id: int, bot: AsyncTeleBot, renew=False):
    print('switch_to_premium')
    """
    Switch user to Premium instantly, and send a message with congratulations.

    user_id
    bot
    renew: is it a second recurring update of the premium subscription?
    """
    data = await App().Dao.user.find_by_user_id(user_id)
    user = UserData(**data)
    
    await App().Dao.user.update({"user_id": user_id,
                                 "subscription": "premium",
                                 "subscription_start_date": datetime.datetime.combine(datetime.datetime.utcnow(), datetime.time.min)
                                })
    if renew:
        txt = CONGRATS_ON_RENEW
    else:
        txt = CONGRATS_ON_PURCHASE
    await bot.send_message(text=txt,
                           chat_id=user_id)

