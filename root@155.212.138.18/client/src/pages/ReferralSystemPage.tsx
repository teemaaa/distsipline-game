
import { useState } from 'react';
import ReferralsList from "@/components/profile/ReferralsList";
import { ReferralBalance } from "@/components/profile/ReferralBalance";
import { useUser } from "@/contexts/UserContext";
import { Award, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

export default function ReferralSystemPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  
  if (!user) return null;

  const botUsername = "bogdistsipliny_bot";
  const referralLink = `https://t.me/${botUsername}?start=${user.telegram_id}`;

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      toast({
        title: "Успешно!",
        description: "Реферальная ссылка скопирована в буфер обмена",
      });
      
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast({
        title: "Ошибка",
        description: "Не удалось скопировать ссылку",
        variant: "destructive",
      });
    }
  };
  
  const shareReferralLink = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Игра БОГ ДИСЦИПЛИНЫ',
          text: 'Присоединяйся к игре БОГ ДИСЦИПЛИНЫ! Используй мою реферальную ссылку:',
          url: referralLink,
        });
        toast({
          title: "Отлично!",
          description: "Реферальная ссылка готова к отправке",
        });
      } else {
        // Fallback для браузеров, не поддерживающих Web Share API
        await copyToClipboard();
        toast({
          title: "Ссылка скопирована",
          description: "Теперь вы можете вставить ссылку в любом приложении",
        });
      }
    } catch (error) {
      console.error("Ошибка при попытке поделиться:", error);
      toast({
        title: "Не удалось поделиться",
        description: "Попробуйте скопировать ссылку вручную",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl">
      <div className="space-y-6">
        <div className="bg-white rounded-lg p-4 md:p-6 shadow-sm">
          <h2 className="text-xl md:text-2xl font-semibold mb-4">Реферальная система</h2>
          
          <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg mb-6">
            <h3 className="text-base md:text-lg font-medium text-blue-900 mb-2 flex items-center">
              <Award className="h-5 w-5 mr-2 shrink-0" />
              Готовый Бизнес под ключ
            </h3>
            <ul className="list-disc list-inside text-sm md:text-base text-blue-800 space-y-2">
              <li>Начисляем рубли за каждого оплатившего игру по вашей ссылке с возможностью вывода денег на
                карту
              </li>
              <li>За оплату по тарифу "365 дней" начисляем 3.333 рубля.</li>
              <li>По тарифу "90 дней" - 1.999 рублей.</li>
              <li>По тарифу "30 дней" - 999 рублей.</li>
              <li>Делитесь реферальной ссылкой в соц сетях и выйдите на заработок от 100.000 в месяц</li>
            </ul>
          </div>

          <div className="mb-8">
            <h3 className="text-base md:text-lg font-medium mb-3">Ваша реферальная ссылка</h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={referralLink}
                readOnly
                className="flex-1 px-3 py-2 border rounded-md bg-gray-50 text-sm md:text-base"
              />
              <Button
                onClick={copyToClipboard}
                variant="outline"
                className={`whitespace-nowrap ${copied ? "border-green-500 text-green-500" : ""}`}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 mr-2 shrink-0" />
                    Скопировано
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 mr-2 shrink-0" />
                    Копировать
                  </>
                )}
              </Button>
            </div>
            <div className="mt-3">
              <Button
                onClick={() => {
                  const shareData = {
                    title: 'БОГ ДИСЦИПЛИНЫ',
                    text: 'Присоединяйся к игре, которая изменит твою жизнь!',
                    url: referralLink,
                  };
                  
                  if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
                    navigator.share(shareData)
                      .then(() => {
                        toast({
                          title: "Успешно!",
                          description: "Ссылка была отправлена",
                        });
                      })
                      .catch((error) => {
                        console.log('Ошибка при попытке поделиться:', error);
                      });
                  } else {
                    copyToClipboard();
                    toast({
                      title: "Внимание",
                      description: "Поделиться не удалось, ссылка скопирована в буфер обмена",
                    });
                  }
                }}
                className="w-full bg-blue-500 hover:bg-blue-600 text-white"
              >
                ПОДЕЛИТЬСЯ
              </Button>
            </div>
          </div>

          
          
          {/*<div>*/}
          {/*  <h3 className="text-base md:text-lg font-medium mb-4">Ваши рефералы</h3>*/}
          {/*  <ReferralsList userId={user.telegram_id} />*/}
          {/*</div>*/}
        </div>
      </div>
    </div>
  );
}
