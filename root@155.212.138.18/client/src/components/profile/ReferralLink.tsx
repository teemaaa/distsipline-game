import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { User } from "@shared/schema";
import { generateReferralLink } from "@shared/utils";

interface ReferralLinkProps {
  user: User;
  botUsername?: string;
}

export default function ReferralLink({ user, botUsername = "bogdistsipliny_bot" }: ReferralLinkProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  // Формируем реферальную ссылку, используя обновленную функцию
  const referralLink = generateReferralLink(user.telegram_id, user.referral_code);

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(`https://${referralLink}`);
      setCopied(true);
      toast({
        title: "Успешно!",
        description: "Реферальная ссылка скопирована в буфер обмена",
        variant: "default",
      });
      
      // Сбрасываем состояние через 2 секунды
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast({
        title: "Ошибка",
        description: "Не удалось скопировать ссылку. Попробуйте вручную.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="text-md font-medium">Реферальная ссылка</h3>
      <p className="text-sm text-gray-500">
        Поделитесь этой ссылкой с друзьями, чтобы они могли присоединиться и указать вас в качестве реферала.
      </p>
      <div className="flex space-x-2">
        <Input 
          className="flex-1" 
          value={referralLink} 
          readOnly
        />
        <Button 
          onClick={copyToClipboard}
          variant={copied ? "outline" : "default"}
          className={copied ? "border-green-500 text-green-500" : ""}
        >
          {copied ? "Скопировано!" : "Копировать"}
        </Button>
      </div>
    </div>
  );
}