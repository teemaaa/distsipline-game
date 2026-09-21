
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import video from "./video_2025-10-10_18-43-02.mp4";
import preview from "./preview.png";
import {Button} from "@/components/ui/button.tsx";

export default function RulesPage() {
  return (
    <div className="container max-w-4xl mx-auto py-6">
      {/*<Card className="overflow-hidden" style={{transform: "translate(0,-20px)", width: "150px", margin:"0 auto"}}>*/}
      {/*  <video poster={preview} width="100%" controls>*/}
      {/*    <source src={video} type="video/mp4"/>*/}
      {/*  </video>*/}
      {/*</Card>*/}
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Правила игры</CardTitle>
          <CardDescription>
            Узнайте подробнее о каждом разделе и механике игры
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible className="w-full">
            <AccordionItem value="tasks">
              <AccordionTrigger>Задачи</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <p>Задачи - это основной элемент игры. Создавайте и выполняйте задачи для:</p>
                  <ul className="list-disc list-inside pl-4 space-y-1">
                    <li>Получения очков опыта и звезд</li>
                    <li>Продвижения по уровням</li>
                    <li>Разблокировки достижений</li>
                  </ul>
                </div>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="levels">
              <AccordionTrigger>Уровни и продвижение</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <p>Система уровней отражает ваш прогресс в формировании привычки к дисциплине:</p>
                  <ul className="list-disc list-inside pl-4 space-y-1">
                    <li>Каждый уровень требует определенное количество дней выполнения задач</li>
                    <li>При пропуске дня прогресс может быть сброшен</li>
                    <li>Защита от сброса поможет сохранить прогресс</li>
                  </ul>
                </div>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="duels">
              <AccordionTrigger>Дуэли</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <ul className="list-disc list-inside space-y-2">
                    <li>
                      <strong>Создание дуэли:</strong> Любой пользователь может создать дуэль, установив условия, ставку и срок.
                    </li>
                    <li>
                      <strong>Ставки:</strong> Вы можете создать дуэль с денежной ставкой. Каждый участник вносит одинаковую сумму в призовой фонд.
                    </li>
                    <li>
                      <strong>Победитель получает:</strong> В индивидуальных дуэлях победитель получает 80% от призового фонда. В командных дуэлях выигрыш делится между участниками выигравшей команды.
                    </li>
                    <li>
                      <strong>Создатель дуэли:</strong> Получает 20% от призового фонда в качестве комиссии (даже если не является победителем).
                    </li>
                    <li>
                      <strong>Условия победы:</strong> Выигрывает тот, кто первым выполнит указанное количество заданий/звезд/дней или наберет наибольшее количество к моменту завершения дуэли.
                    </li>
                    <li>
                      <strong>Штраф за выход:</strong> Если вы покидаете активную дуэль, внесенная ставка не возвращается и остается в призовом фонде.
                    </li>
                    <li>
                      <strong>Рейтинговая система:</strong> За победы в дуэлях вы получаете рейтинговые очки. Индивидуальные победы дают 50 очков, командные — 30 очков каждому члену команды.
                    </li>
                    {/*<li>*/}
                    {/*  <strong>Сезоны:</strong> Рейтинги обновляются каждые 70 дней с началом нового сезона. История прошлых сезонов сохраняется.*/}
                    {/*</li>*/}
                  </ul>
                </div>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="shop">
              <AccordionTrigger>Магазин</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <p>В магазине вы можете приобрести:</p>
                  <ul className="list-disc list-inside pl-4 space-y-1">
                    <li>Защиту от сброса уровня</li>
                    <li>Уникальные эмодзи для задач</li>
                    <li>Особые значки профиля</li>
                  </ul>
                </div>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="achievements">
              <AccordionTrigger>Достижения</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2">
                  <p>Получайте достижения за:</p>
                  <ul className="list-disc list-inside pl-4 space-y-1">
                    <li>Выполнение определенного количества задач</li>
                    <li>Достижение высоких уровней</li>
                    <li>Победы в дуэлях</li>
                    <li>Особые действия и события</li>
                  </ul>
                </div>
              </AccordionContent>
            </AccordionItem>

            {/*<AccordionItem value="referrals">*/}
            {/*  <AccordionTrigger>Реферальная система</AccordionTrigger>*/}
            {/*  <AccordionContent>*/}
            {/*    <div className="space-y-2">*/}
            {/*      <p className="font-bold">Готовый Бизнес под ключ</p>*/}
            {/*      <ul className="list-disc list-inside pl-4 space-y-1">*/}
            {/*        <li>Начисляем рубли за каждого оплатившего игру по вашей ссылке с возможностью вывода денег на*/}
            {/*          карту*/}
            {/*        </li>*/}
            {/*        <li>За оплату по тарифу "365 дней" начисляем 3.333 рубля.</li>*/}
            {/*        <li>По тарифу "90 дней" - 1.999 рублей.</li>*/}
            {/*        <li>По тарифу "30 дней" - 999 рублей.</li>*/}
            {/*        <li>Делитесь реферальной ссылкой в соц сетях и выйдите на заработок от 100.000 в месяц</li>*/}
            {/*      </ul>*/}
            {/*    </div>*/}
            {/*  </AccordionContent>*/}
            {/*</AccordionItem>*/}
          </Accordion>
        </CardContent>
      </Card>
      <Button style={{marginLeft: "auto", marginRight: "auto"}} className="flex gap-2 mt-4"><span className="material-icons mr-3">dashboard</span><a href="/">Перейти к задачам</a></Button>
    </div>
  );
}
