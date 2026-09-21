import React, { useEffect, useState } from 'react';
import { useLocation, useRoute } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, CheckCircle, ArrowLeft, Loader2 } from 'lucide-react';

const PaymentResultPage = () => {
  const [, setLocation] = useLocation();
  const [success, setSuccess] = useState<boolean | null>(null);

  // Get orderId from URL search params
  const searchParams = new URLSearchParams(window.location.search);
  const orderId = searchParams.get('orderId');

  const { data, isLoading, error } = useQuery({
    queryKey: ['/api/check-payment', orderId],
    queryFn: async () => {
      if (!orderId) return null;
      const response = await fetch(`/api/check-payment/${orderId}`);
      if (!response.ok) {
        throw new Error('Не удалось проверить статус платежа');
      }
      return response.json();
    },
    enabled: !!orderId,
    retry: 3,
    refetchInterval: (data) => {
      if (!data) return false;
      return (data.status === 'pending' || data.status === 'waiting_for_capture') ? 2000 : false;
    },
  });

  useEffect(() => {
    if (data) {
      const isSuccessful = data.status === 'succeeded';
      setSuccess(isSuccessful);

      // Redirect back to wallet page after successful payment
      if (isSuccessful) {
        setTimeout(() => {
          setLocation('/wallet');
        }, 3000);
      }
    }
  }, [data]);

  const goHome = () => {
    setLocation('/');
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-center">Проверка платежа</CardTitle>
            <CardDescription className="text-center">Пожалуйста, подождите...</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center py-8">
            <Loader2 className="h-16 w-16 text-primary animate-spin mb-4" />
            <p className="text-center text-muted-foreground">
              Проверяем статус вашего платежа...
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  let statusMessage = '';
  let icon = null;
  let iconColor = '';

  if (data?.status === 'succeeded') {
    statusMessage = 'Платёж успешно проведен! Перенаправляем вас обратно...';
    icon = <CheckCircle className="h-16 w-16 text-green-500 mb-4" />;
    iconColor = 'text-green-500';
  } else if (data?.status === 'canceled') {
    const reason = data.cancellation_details?.reason;
    if (reason === 'insufficient_funds') {
      statusMessage = 'Недостаточно средств на карте';
    } else if (reason === 'expired_on_confirmation') {
      statusMessage = 'Время ожидания подтверждения платежа истекло';
    } else {
      statusMessage = 'Платеж был отменен';
    }
    icon = <AlertCircle className="h-16 w-16 text-red-500 mb-4" />;
    iconColor = 'text-red-500';
  } else if (error) {
    statusMessage = error.message;
    icon = <AlertCircle className="h-16 w-16 text-red-500 mb-4" />;
    iconColor = 'text-red-500';
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-center">
            {success ? 'Оплата успешна!' : 'Статус платежа'}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center py-8">
          {success ? (
            <>
              <div className="bg-green-100 rounded-full p-4 mb-4">
                <CheckCircle className="h-16 w-16 text-green-600" />
              </div>
              <h2 className="text-2xl font-semibold text-center text-green-700 mb-4">
                🎉 Спасибо за оплату! 🎊
              </h2>
              <div className="flex flex-col items-center gap-2">
                <p className="text-center text-green-600 text-lg font-medium">
                  Желаем успехов в игре! ⭐
                </p>
                <p className="text-center text-green-600 text-lg">
                  🚀 ВПЕРЕД К НОВЫМ ВЕРШИНАМ 🏆
                </p>
              </div>
            </>
          ) : (
            <>
              {icon}
              <p className={`text-center ${iconColor} mb-4`}>
                {statusMessage}
              </p>
            </>
          )}

          {data && (
            <div className="w-full space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="font-medium">ID платежа:</span>
                <span>{data.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-medium">Статус:</span>
                <span>{data.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-medium">Сумма:</span>
                <span>{data.amount?.value} {data.amount?.currency}</span>
              </div>
              {data.description && (
                <div className="flex justify-between">
                  <span className="font-medium">Описание:</span>
                  <span>{data.description}</span>
                </div>
              )}
              {data.created_at && (
                <div className="flex justify-between">
                  <span className="font-medium">Дата создания:</span>
                  <span>{new Date(data.created_at).toLocaleString()}</span>
                </div>
              )}
              {data.captured_at && (
                <div className="flex justify-between">
                  <span className="font-medium">Дата проведения:</span>
                  <span>{new Date(data.captured_at).toLocaleString()}</span>
                </div>
              )}
              {data.cancellation_details && (
                <div className="flex justify-between">
                  <span className="font-medium">Причина отмены:</span>
                  <span>{data.cancellation_details.reason}</span>
                </div>
              )}
              {data.metadata && Object.keys(data.metadata).length > 0 && (
                <div className="flex justify-between">
                  <span className="font-medium">Метаданные:</span>
                  <span>{JSON.stringify(data.metadata)}</span>
                </div>
              )}
            </div>
          )}

          {data && (
            <pre className="mt-6 w-full text-xs bg-gray-100 p-4 rounded overflow-x-auto">
              {JSON.stringify(data, null, 2)}
            </pre>
          )}
        </CardContent>
        <CardFooter className="flex justify-center">
          <Button onClick={goHome}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            На главную
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
};

export default PaymentResultPage;