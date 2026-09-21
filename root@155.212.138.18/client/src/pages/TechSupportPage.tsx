import React, {useState} from 'react';
import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/contexts/UserContext';
import { SHOP_EMOJIS, SHOP_BADGES } from '@/constants/shop';
import {
  Shield,
  Award,
  Star,
  Trophy,
  Brain,
  Crown,
  User,
  Briefcase,
  Calendar,
  Clock,
  Coins,
  Loader2,
  Medal
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import AchievementsSection from '@/components/profile/AchievementsSection';
import {getBadgeIcon} from "@/components/ui/get-badge-icon.tsx";
import {Textarea} from "@/components/ui/textarea.tsx";
import {Button} from "@/components/ui/button.tsx";
import {toast, useToast} from "@/hooks/use-toast.ts";

export default function TechSupportPage() {
  const { user } = useUser();
  const [message, setMessage] = useState("");
  const [isSendLoading, setIsSendLoading] = useState(false);
  const { toast } = useToast();

  if (!user) {
    return (
      <div className="flex justify-center items-center h-[80vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-2">Загрузка...</span>
      </div>
    );
  }

  const sendHandler = async () => {
    setIsSendLoading(true);
    if (!message || message.trim() === "") {
      toast({
        title: "Ошибка",
        description: "Поле сообщения не должно быть пустым",
        variant: "destructive"
      });
    }
    try {
      const response = await fetch(`/api/users/${user.telegram_id}/support`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({message})
      });
      if (response.ok) {
        toast({
          title: "Отправлено",
          description: "Ваше сообщение отправлено сотрудникам технической поддержки. Мы свяжемся с вами в Телеграмм",
        });
        setIsSendLoading(false);
      } else {
        setIsSendLoading(false);
        console.error("Ошибка при отправке сообщения в техподдержку: код", response.status, `Сообщение: ${message}`);
      }
    } catch (error) {
      console.error("Ошибка при проверке лимита задач:", error);
    }
  }

  return (
    <div className="container max-w-4xl mx-auto py-6">
      <div className="grid gap-6">
        <Card>
          <CardHeader className="pb-2">
                <CardTitle className="text-2xl">Техническая поддержка</CardTitle>
                <CardDescription>Отправьте нам сообщение и мы свяжемся с вами в ближайшее время</CardDescription>
          </CardHeader>
          <CardContent>
              <Textarea value={message} rows={7} onChange={e => setMessage(e.target.value)}/>
              <Button className="mt-3 w-full" disabled={isSendLoading} onClick={sendHandler}>{isSendLoading ? 'Отправка...' : 'Отправить'}</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}