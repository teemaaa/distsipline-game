import { useState } from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Loader2, ArrowRight, DollarSign, Copy, Check } from "lucide-react";


const withdrawalFormSchema = z.object({
  amount: z.number().min(100, 'Минимальная сумма вывода 100').max(100000, 'Максимальная сумма вывода 100,000'),
  cardNumber: z.string()
    .min(16, 'Номер карты должен содержать 16 цифр')
    .max(19, 'Номер карты слишком длинный'),
  cardHolder: z.string()
    .min(3, 'Укажите имя держателя карты')
    .max(50, 'Имя держателя карты слишком длинное')
});

export function ReferralBalance({ userId, balance }: {userId: string, balance: number | null}) {
  const [loading, setLoading] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm({
    resolver: zodResolver(withdrawalFormSchema),
    defaultValues: {
      amount: 0,
      cardNumber: '',
      cardHolder: ''
    }
  });
  
  // Функция для копирования данных в буфер обмена
  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedField(field);
      toast({
        title: 'Скопировано',
        description: 'Данные скопированы в буфер обмена',
      });
      
      // Сбрасываем статус копирования через 2 секунды
      setTimeout(() => {
        setCopiedField(null);
      }, 2000);
    }).catch(err => {
      console.error('Не удалось скопировать текст: ', err);
      toast({
        title: 'Ошибка',
        description: 'Не удалось скопировать данные',
        variant: 'destructive'
      });
    });
  };

  type WithdrawFormData = { amount: number; cardNumber: string; cardHolder: string };
  
  const handleWithdraw = async (data: WithdrawFormData) => {
    try {
      setLoading(true);
      await apiRequest('/api/referrals/withdraw', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      toast({
        title: 'Успешно',
        description: 'Заявка на вывод средств создана'
      });
      form.reset();
    } catch (error: any) {
      toast({
        title: 'Ошибка',
        description: error?.message || 'Произошла ошибка при создании заявки',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center">
          <DollarSign className="mr-2 h-5 w-5" />
          Баланс реферальной программы
        </CardTitle>
        <CardDescription>
          Вы можете выводить средства, заработанные в реферальной программе
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col md:flex-row md:justify-between items-start md:items-center gap-4 mb-4">
          <div>
            <p className="text-sm text-muted-foreground mb-1">Ваш баланс:</p>
            <p className="text-3xl font-bold">{balance || 0} ₽</p>
          </div>
          <Button onClick={() => form.trigger()} disabled={loading || !balance || balance < 100}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Обработка...
              </>
            ) : (
              <>
                Вывести средства
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
        </div>
        <form onSubmit={form.handleSubmit(handleWithdraw)}>
          <div className="space-y-4">
            <div className="grid w-full gap-1.5">
              <Label htmlFor="amount">Сумма (₽)</Label>
              <Input 
                type="number" 
                id="amount" 
                placeholder="Укажите сумму вывода" 
                {...form.register("amount", { valueAsNumber: true })} 
              />
            </div>
            
            <div className="grid w-full gap-1.5">
              <Label htmlFor="cardNumber">Номер карты</Label>
              <div className="flex">
                <Input 
                  type="text" 
                  id="cardNumber" 
                  placeholder="0000 0000 0000 0000" 
                  className="rounded-r-none"
                  {...form.register("cardNumber")} 
                />
                <Button 
                  type="button"
                  variant="secondary" 
                  className="rounded-l-none px-3"
                  onClick={() => copyToClipboard(form.getValues("cardNumber"), "cardNumber")}
                >
                  {copiedField === "cardNumber" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            
            <div className="grid w-full gap-1.5">
              <Label htmlFor="cardHolder">Имя держателя карты</Label>
              <div className="flex">
                <Input 
                  type="text" 
                  id="cardHolder" 
                  placeholder="IVAN IVANOV" 
                  className="rounded-r-none"
                  {...form.register("cardHolder")} 
                />
                <Button 
                  type="button"
                  variant="secondary" 
                  className="rounded-l-none px-3"
                  onClick={() => copyToClipboard(form.getValues("cardHolder"), "cardHolder")}
                >
                  {copiedField === "cardHolder" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Обработка...
                </>
              ) : 'Вывести средства'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}