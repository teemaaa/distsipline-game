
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
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  
  const botUsername = "bogdistsipliny_bot";
  
  // Приоритет ID: нативный Telegram SDK -> user из базы -> сохраненный в localStorage
  const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
  const actualTgId = tgUser?.id 
    ? String(tgUser.id) 
    : (user?.telegram_id || localStorage.getItem('telegram_id') || '');

  const referralLink = actualTgId ? `https://t.me/${botUsername}?start=${actualTgId}` : `https://t.me/${botUsername}`;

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
  
                const shareReferralLink = () => {
    // На iOS и браузерах с реальным Web Share вызываем нативное системное меню
    if (typeof navigator !== "undefined" && navigator.share && !/android/i.test(navigator.userAgent)) {
      navigator.share({
        title: "БОГ ДИСЦИПЛИНЫ",
        text: "Присоединяйся к игре БОГ ДИСЦИПЛИНЫ!",
        url: referralLink,
      }).catch((err) => {
        if (err?.name !== "AbortError") {
          setIsShareModalOpen(true);
        }
      });
      return;
    }

    // На Android в WebView открываем меню выбора
    setIsShareModalOpen(true);
  };

  const shareToTg = () => {
    const text = encodeURIComponent("Присоединяйся к игре БОГ ДИСЦИПЛИНЫ!");
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${text}`;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink) {
      tg.openTelegramLink(shareUrl);
    } else {
      window.open(shareUrl, "_blank");
    }
    setIsShareModalOpen(false);
  };

  const shareToWa = () => {
    const text = encodeURIComponent("Присоединяйся к игре БОГ ДИСЦИПЛИНЫ! " + referralLink);
    const waUrl = `https://api.whatsapp.com/send?text=${text}`;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openLink) {
      tg.openLink(waUrl);
    } else {
      window.open(waUrl, "_blank");
    }
    setIsShareModalOpen(false);
  };

  const shareToVk = () => {
    const vkUrl = `https://vk.com/share.php?url=${encodeURIComponent(referralLink)}&title=${encodeURIComponent("Игра БОГ ДИСЦИПЛИНЫ")}`;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openLink) {
      tg.openLink(vkUrl);
    } else {
      window.open(vkUrl, "_blank");
    }
    setIsShareModalOpen(false);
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
              <li>За оплату игры начисляем 3.333 рубля.</li>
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
                onClick={shareReferralLink}
                className="w-full bg-blue-500 hover:bg-blue-600 text-white"
              >
                ПОДЕЛИТЬСЯ
              </Button>
            </div>
          </div>

          
          
          {/* Баланс и вывод средств */}
          <div className="mb-6">
            <ReferralBalance userId={actualTgId} balance={user?.rubles || 0} />
          </div>

          {/* Список приглашенных рефералов */}
          <div>
            <h3 className="text-base md:text-lg font-medium mb-4">Ваши рефералы</h3>
            <ReferralsList userId={actualTgId} />
          </div>
        </div>
      </div>
      {/* Модальное окно выбора приложения для отправки */}
      {isShareModalOpen && (
        <div 
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsShareModalOpen(false)}
        >
          <div 
            className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl p-5 space-y-4 shadow-xl animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="font-semibold text-lg text-gray-900">Поделиться ссылкой</h3>
              <button 
                onClick={() => setIsShareModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold px-2"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={shareToTg}
                className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-medium shadow-sm transition-all"
              >
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .37z"/></svg>
                Отправить в Telegram
              </button>

              <button
                type="button"
                onClick={shareToWa}
                className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-sm transition-all"
              >
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0012.04 2zm0 18.09c-1.49 0-2.94-.4-4.21-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.106 8.106 0 01-1.25-4.32c0-4.5 3.66-8.16 8.16-8.16 2.18 0 4.23.85 5.77 2.39 1.54 1.54 2.39 3.59 2.39 5.77 0 4.5-3.66 8.17-8.17 8.17zm4.47-6.11c-.25-.12-1.45-.72-1.68-.8-.23-.08-.39-.12-.56.12-.17.25-.64.8-.79.97-.14.17-.29.19-.53.07-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.43h-.47c-.17 0-.43.06-.66.31-.22.25-.86.84-.86 2.05s.88 2.38 1 2.55c.12.17 1.74 2.65 4.21 3.72.59.25 1.05.41 1.41.52.59.19 1.13.16 1.56.1.47-.07 1.45-.59 1.66-1.17.2-.57.2-1.07.14-1.17-.05-.1-.22-.17-.46-.29z"/></svg>
                Отправить в WhatsApp
              </button>

              <button
                type="button"
                onClick={() => { copyToClipboard(); setIsShareModalOpen(false); }}
                className="w-full py-2.5 px-4 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 font-medium text-sm transition-all"
              >
                Скопировать ссылку
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
