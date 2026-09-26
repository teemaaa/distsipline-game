import React, {useEffect, useState} from "react";
import { useQuery } from "@tanstack/react-query";
import {toast, useToast} from "@/hooks/use-toast";
import { useUser } from "@/contexts/UserContext";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {Option, Shield} from "lucide-react";
import {Label} from "@/components/ui/label.tsx";
import {number} from "zod";
import {Table} from "@/components/ui/table.tsx";
import {List} from "@radix-ui/react-tabs";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select.tsx";
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from "@/components/ui/dialog.tsx";
import {Textarea} from "@/components/ui/textarea.tsx";

export default function AdminPage() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsloading] = useState(false);
  const [dateStart, setDateStart] = useState(new Date().toISOString().split('T')[0]);
  const [dateEnd, setDateEnd] = useState(new Date().toISOString().split('T')[0]);
  const [regCount, setRegCount] = useState<number>(null);
  const [regVip, setRegVip] = useState<number>(null);
  const [referralsCount, setReferralsCount] = useState<number>(null);
  const [referralsPrem, setReferralsPrem] = useState<number>(null);
  const [firstLevelPayment, setFirstLevelPayment] = useState<number>(null);
  const [firstLevelFree, setFirstLevelFree] = useState<number>(null);
  const [fullGamePayment, setFullGamePayment] = useState<number>(null);
  const [fullGamePayment30, setFullGamePayment30] = useState<number>(null);
  const [fullGamePayment90, setFullGamePayment90] = useState<number>(null);
  const [fullGamePayment365, setFullGamePayment365] = useState<number>(null);
  const [fullGameFree, setFullGameFree] = useState<number>(null);
  const [cash, setCash] = useState<number>(null)
  const [activeTab, setActiveTab] = useState('statistic');
  const [persons, setPersons] = useState([]);
  const [personsLoading, setPersonsLoading] = useState(false);
  const [personsFilter, setPersonsFilter] = useState<{
    dateStart: string |null,
    dateEnd: string | null,
    isVip: number,
    level: number,
    firstLevel: boolean,
    fullGame: boolean,
    notVisited: boolean,
  }>({
    dateStart: new Date().toISOString().split("T")[0],
    dateEnd: new Date().toISOString().split("T")[0],
    isVip: -1,
    level: -1,
    firstLevel: false,
    fullGame: false,
    notVisited: false,
  });
  const [mailings, setMailings] = useState([]);
  const [showAddMailingModal, setShowMailingModal] = useState(false);
  const [mailingTitle, setMailingTitle] = useState("");
  const [mailingType, setMailingType] = useState('by_subscriber_list');
  const [mailingStartDate, setMailingStartDate] = useState("");
  const [mailingPeriod, setMailingPeriod] = useState(24);
  const [mailingTrigger, setMailingTrigger] = useState("-");
  const [showMailingMessageAdd, setShowMailingMessageAdd] = useState(false);
  const [showMailingMessageEdit, setShowMailingMessageEdit] = useState(false);
  const [mailingMessage, setMailingMessage] = useState({
    id: null,
    mailing_id: null,
    text: "",
    order: 0,
    image_link: null,
    video_link: null,
  })
  const [selectedFile, setSelectedFile] = useState(null);
  const [messagesLoading, setMessagesLoading] = useState(false)

  const handleUpload = async () => {
    if (selectedFile) {
      const formData = new FormData();
      formData.append('file', selectedFile);
      setIsloading(true);
      try {
        const response = await fetch('/api/file-upload', {
          method: 'POST',
          body: formData,
        });

        if (response.ok) {
          const data = await response.json();

          if (selectedFile.type.startsWith('image/')) {
            setMailingMessage({...mailingMessage, image_link: data.fileName})
          } else {
            setMailingMessage({...mailingMessage, video_link: data.fileName})
          }
          setIsloading(false);
          console.log('Upload successful:', data);
        } else {
          const data = await response.json();
            toast({
              title: "Ошибка загрузки файла",
              description: data.message === 'File too large' ? "Файл недопустимого размера. Рекомендуемый размер файла - до 200 МБ" : data.message,
              variant: "destructive"
            })
            setSelectedFile(null);
            setIsloading(false);

        }
      } catch (error) {
        console.log(error);
        toast({
          title: "Ошибка загрузки файла",
          description: "Что-то пошло не так. Попробуйте позже или обратитесь в техподдержку",
          variant: "destructive"
        })
        setSelectedFile(null);
        setIsloading(false);
        console.error('Upload failed:', error);
      }
    } else {
      alert('Please select a file to upload.');
    }
  };

  const handleFileChange = (event) => {
    if (event.target.files && event.target.files[0]) {
      setSelectedFile(event.target.files[0]);
    }
  };

  useEffect(() => {
    if (selectedFile) {
      handleUpload().then()
    }
  }, [selectedFile]);

  useEffect(() => {
    setIsloading(true);
    let adminToken = localStorage.getItem('admin');
    if (!adminToken) {
      adminToken = prompt("Введите секретный код администратора").trim().toUpperCase();
    }
    fetch(`/api/isadmin/${adminToken}`).then(res => {
      res.json().then(obj => {
        setIsAdmin(obj?.isAdmin || false);
        if (obj?.isAdmin) {
          localStorage.setItem('admin', adminToken);
        }
        setIsloading(false);
      }).catch(() => setIsloading(false))
    })
  }, []);

  type Statistic = {
    regCount: number;
    regVip: number;
    referralsCount: number;
    referralsPrem: number;
    firstLevelPayment: number;
    firstLevelFree: number;
    fullGamePayment: number;
    fullGamePayment30: number;
    fullGamePayment90: number;
    fullGamePayment365: number;
    fullGameFree: number;
    cash: number;
  }

  useEffect(() => {
    const getStatistic = async () => {
      setIsloading(true);
      const dateEndTomorrow = dateEnd ? new Date(dateEnd) : null;
      if (dateEndTomorrow) {
        dateEndTomorrow.setDate(dateEndTomorrow.getDate() + 1);
      }
      const response = await fetch(`/api/admin-panel/statistic`, {
        method: 'post',
        headers: {'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          dateStart: dateStart,
          dateEnd: dateEndTomorrow?.toISOString().split('T')[0],
          adminToken: localStorage.getItem('admin')
        })
      });
      if (response.ok) {
        const data: Statistic = await response.json();
        setRegCount(data.regCount);
        setRegVip(data.regVip);
        setReferralsCount(data.referralsCount);
        setReferralsPrem(data.referralsPrem);
        setFirstLevelPayment(data.firstLevelPayment);
        setFirstLevelFree(data.firstLevelFree);
        setFullGamePayment(data.fullGamePayment);
        setFullGamePayment30(data.fullGamePayment30);
        setFullGamePayment90(data.fullGamePayment90);
        setFullGamePayment365(data.fullGamePayment365);
        setFullGameFree(data.fullGameFree);
        setCash(data.cash);
      }
      setIsloading(false);
    }
    getStatistic().then()
  }, [dateStart, dateEnd])

  const getPersons = async () => {
    setPersonsLoading(true);
    try {
      const response = await fetch("/api/admin-panel/persons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...personsFilter,
          adminToken: localStorage.getItem("admin")
        })
      });
      if (response.ok) {
        const data = await response.json();
        setPersons(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setPersonsLoading(false);
    }
  };

  const getMailings = async () => {
    setPersonsLoading(true)
    const response = await fetch(`/api/admin-panel/mailings/${localStorage.getItem('admin')}`, {
      method: 'get',
    });
    if (response.ok) {
      const data = await response.json();
      setMailings([...data])
    }
    setPersonsLoading(false);
  }

  // Фоновая загрузка рассылок
  const getMailingsHidden = async () => {
    const response = await fetch(`/api/admin-panel/mailings/${localStorage.getItem('admin')}`, {
      method: 'get',
    });
    if (response.ok) {
      const data = await response.json();
      setMailings([...data])
    }
  }

  useEffect(() => {
    getPersons(); getMailings();
  }, [personsFilter])

  useEffect(() => {
    if (activeTab === "mailings") {
      getMailings().then();
    }
  }, [activeTab]);

  useEffect(() => {
    if (mailingType === "by_subscriber_list") {
      setMailingStartDate("");
      setMailingTrigger("-");
    }
  }, [mailingType]);

  const clearPersonsFilter = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const defaultStart = `${year}-${month}-01`;
    const defaultEnd = `${year}-${month}-${day}`;
    setPersonsFilter({
      dateStart: defaultStart,
      dateEnd: defaultEnd,
      isVip: -1,
      level: -1,
      firstLevel: false,
      fullGame: false,
      notVisited: false,
    });
  };

  const removeUser = async (userID: string) => {
    setPersonsLoading(true);
    const response = await fetch(`/api/users/${userID}`, {method: 'delete'});
    if (response.ok) {
      await getPersons();
      toast({
        title: "Пользователь удалён",
        description: `Пользователь успешно удалён`,
        variant: "default"
      });
    }
  }

  const clearMailingForm = () => {
    setMailingTitle("");
    setMailingTrigger("-");
    setMailingPeriod(24);
    setMailingType("by_subscriber_list");
    setMailingStartDate("");
  }

  const addMailing = async () => {
    setIsloading(true);

    if (mailingType === "by_subscriber_list") {
      if (mailingStartDate === "") {
        toast({
          title: "Ошибка",
          description: "Не указаны дата и время начала рассылки",
          variant: "destructive"
        })
        setIsloading(false);
        return;
      }
    } else {
      if (mailingTrigger === "-") {
        toast({
          title: "Ошибка",
          description: "Не выбрано событие для старта рассылки",
          variant: "destructive"
        })
        setIsloading(false);
        return;
      }
    }

    const response = await fetch("/api/admin-panel/mailings",
      {
        method: "post", headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          title: mailingTitle,
          type: mailingType,
          period: mailingPeriod,
          startDate: mailingStartDate !== "" ? mailingStartDate : null,
          trigger: mailingTrigger !== "-" ? mailingTrigger : null,
          adminToken: localStorage.getItem('admin'),
        })
      })

    if (response.ok) {
      await getMailingsHidden();
      toast({
        title: "Рассылка добавлена",
        description: `Рассылка "${mailingTitle}" успешно добавлена`,
        variant: "default"
      });
      clearMailingForm();
      setShowMailingModal(false);
      setIsloading(false);
    }

  }

  const addUserToMailing = async (person, mailing) => {
    setIsloading(true);
    const response = await fetch("/api/admin-panel/mailings",
      {
        method: "PATCH", headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          id: mailing.id,
          usersForAdd: [person.telegram_id],
          adminToken: localStorage.getItem('admin'),
        })
      })

    if (response.ok) {
      await getMailings();
      toast({
        title: "Пользователь подписан",
        description: `Пользователь ${person.nickname || person.username} успешно подписан на рассылку "${mailing.title}"`,
        variant: "default"
      });
      setIsloading(false);
    }
  }

  const removeUserFromMailing = async (person, mailing) => {
    if (messagesLoading) return;
    setMessagesLoading(true);
    const response = await fetch("/api/admin-panel/mailings",
      {
        method: "PATCH", headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          id: mailing.id,
          usersForDelete: [person.user_id],
          adminToken: localStorage.getItem('admin'),
        })
      })

    if (response.ok) {
      await getMailings();
      toast({
        title: "Пользователь отписан",
        description: `Пользователь ${person.nickname || person.username} успешно отписан от рассылки "${mailing.title}"`,
        variant: "default"
      });
      setMessagesLoading(false);
    }
  }

  const addMessageToMailing = async (mailing) => {
    setIsloading(true);

    if (mailingMessage.text === "") {
      toast({
        title: "Ошибка",
        description: "Не введён текст сообщения",
        variant: "destructive"
      })
    }

    const response = await fetch("/api/admin-panel/mailings",
      {
        method: "PATCH", headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          id: mailing.id,
          messagesForAdd: [mailingMessage],
          adminToken: localStorage.getItem('admin'),
        })
      })

    if (response.ok) {
      await getMailings();
      toast({
        title: "Сообщение успешно добавлено",
        description: `Сообщение успешно добавлено в рассылку "${mailing.title}"`,
        variant: "default"
      });
      setShowMailingMessageAdd(false);
      setIsloading(false);
    }
  }

  const editMessage = async (mailing) => {
    setIsloading(true);

    if (mailingMessage.text === "") {
      toast({
        title: "Ошибка",
        description: "Не введён текст сообщения",
        variant: "destructive"
      })
    }

    const response = await fetch("/api/admin-panel/mailings",
      {
        method: "PATCH", headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          id: mailing.id,
          messagesForEdit: [mailingMessage],
          adminToken: localStorage.getItem('admin'),
        })
      })

    if (response.ok) {
      await getMailings();
      toast({
        title: "Сообщение успешно отредактировано",
        description: `Сообщение в рассылке "${mailing.title}" отредактировано`,
        variant: "default"
      });
      setShowMailingMessageEdit(false);
      setIsloading(false);
    }
  }

  const removeMailing = async (mailingID: string) => {
    setPersonsLoading(true);
    const response = await fetch(`/api/admin-panel/mailings`, {method: 'delete', headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        id: mailingID,
        adminToken: localStorage.getItem('admin'),
      })
    })
    if (response.ok) {
      await getPersons();
      toast({
        title: "Рассылка удалена",
        description: `Рассылка успешно удалена`,
        variant: "default"
      });
    }
  }

  const changeOrder = async (mailing, message, orderDelta) => {
    if (messagesLoading) return;
    let messagesForEdit = [];
    setMessagesLoading(true);
    if (orderDelta > 0) {
      const nextMessage = mailing.messages.find(m => (m.order === message.order + 1));
      if (!nextMessage) return;
      messagesForEdit = [{...message, order: message.order + 1},
        {...nextMessage, order: nextMessage.order - 1}]
    } else {
      const prevMessage = mailing.messages.find(m => (m.order === message.order - 1));
      if (!prevMessage) return;
      messagesForEdit = [{...message, order: message.order - 1},
        {...prevMessage, order: prevMessage.order + 1}]
    }

    const response = await fetch("/api/admin-panel/mailings",
      {
        method: "PATCH", headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          id: mailing.id,
          messagesForEdit: messagesForEdit,
          adminToken: localStorage.getItem('admin'),
        })
      })

    if (response.ok) {
      await getMailingsHidden();
      setMessagesLoading(false);
    }
  }

  const deleteMessage = async (mailing, message) => {
    setMessagesLoading(true);
    const response = await fetch("/api/admin-panel/mailings",
      {
        method: "PATCH", headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          id: mailing.id,
          messagesForDelete: [message],
          adminToken: localStorage.getItem('admin'),
        })
      })

    if (response.ok) {
      await getMailingsHidden();
      toast({
        title: "Сообщение удалено",
        description: `Сообщение успешно удалено из рассылки "${mailing.title}"`,
        variant: "default"
      });
      setMessagesLoading(false);
    }
  }

  const mailingActivate = async (mailing, isActive) => {
    setPersonsLoading(true);
    const response = await fetch("/api/admin-panel/mailings",
      {
        method: "PATCH", headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          id: mailing.id,
          is_active: isActive,
          adminToken: localStorage.getItem('admin'),
        })
      })
    if (response.ok) {
      await getMailingsHidden();
      toast({
        title: isActive ? "Рассылка включена" : "Рассылка выключена",
        description: `Рассылка "${mailing.title}" успешно ${isActive ? "включена" : "выключена"}`,
        variant: "default"
      });
      setPersonsLoading(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-12">
        <LoadingSpinner size="large" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="container mx-auto p-4 sm:p-6 notranslate" translate="no">
        <div className="text-center py-12">
          <Shield className="mx-auto h-12 w-12 text-red-500 mb-4" />
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
            Доступ запрещен
          </h2>
          <p className="text-gray-600">У вас нет доступа к этой странице.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-2">Админ-панель</h1>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-4">
        <Button 
          onClick={() => setActiveTab("statistic")} 
          variant={activeTab === "statistic" ? "secondary" : "outline"}
          className="w-full text-sm font-medium py-2 h-auto"
        >
          Статистика
        </Button>
        <Button 
          onClick={() => setActiveTab("persons")} 
          variant={activeTab === "persons" ? "secondary" : "outline"}
          className="w-full text-sm font-medium py-2 h-auto"
        >
          Участники
        </Button>
        <Button 
          onClick={() => setActiveTab("mailings")} 
          variant={activeTab === "mailings" ? "secondary" : "outline"}
          className="w-full text-sm font-medium py-2 h-auto"
        >
          Рассылки
        </Button>
        <a 
          href="https://t.me/bogdistsiplini_admin_bot?start=AAGM9sRTISCEzy" 
          target="_blank" 
          rel="noreferrer"
          className="w-full block"
        >
          <Button className="w-full text-sm font-medium py-2 h-auto" variant="outline">
            Админ-бот
          </Button>
        </a>
      </div>

      {activeTab === 'statistic' && <Card className="mb-6">
        <CardHeader>
          <CardTitle>Статистика</CardTitle>
          <CardDescription>Действия со служебных аккаунтов программиста и автора игры в статистике не
            учитываются</CardDescription>
        </CardHeader>
        <CardContent>
          <Label>Выберите период:</Label>
          <div className="flex flex-wrap gap-2 mb-3 items-center">
            <div className="flex gap-2 items-center">
              <Label>с</Label>
              <Input value={dateStart} onChange={e => setDateStart(e.target.value)} type="date" className="mr-3"/>
            </div>
            <div className="flex gap-2 items-center">
              <Label>по</Label>
              <Input value={dateEnd} onChange={e => setDateEnd(e.target.value)} type="date" className="mr-3"/>
            </div>
          </div>
          <h2 className="text-lg mt-4 font-bold">Пользователи</h2>
          <Table>
            <tbody>
            <tr className="mb-2 mt-2">
              <td scope="col">Количество зарегистрировавшихся:</td>
              <td scope="col">{regCount}</td>
            </tr>
            <tr className="mb-2 mt-2">
              <td scope="col">Из них по секретной VIP ссылке:</td>
              <td scope="col">{regVip}</td>
            </tr>
            </tbody>
          </Table>

          {/*<h2 className="text-lg mt-4 font-bold">Рефералы</h2>*/}
          {/*<Table>*/}
          {/*  <tbody>*/}
          {/*  <tr className="mb-2 mt-2">*/}
          {/*    <td scope="col">Количество рефералов:</td>*/}
          {/*    <td scope="col">{referralsCount}</td>*/}
          {/*  </tr>*/}
          {/*  <tr className="mb-2 mt-2">*/}
          {/*    <td scope="col">Из них купили полную версию:</td>*/}
          {/*    <td scope="col">{referralsPrem}</td>*/}
          {/*  </tr>*/}
          {/*  <tr className="mb-2 mt-2">*/}
          {/*    <td scope="col">Сумма вознаграждений по реферальной программе:</td>*/}
          {/*    <td>Расчёт показателя в разработке в связи с изменением реферальной системы</td>*/}
          {/*    /!*<td scope="col">{referralsPrem * 3333}&nbsp;р.</td>*!/*/}
          {/*  </tr>*/}
          {/*  </tbody>*/}
          {/*</Table>*/}

          <h2 className="text-lg mt-4 font-bold">Продажи</h2>
          <Table>
            <tbody>
            <tr className="mb-2 mt-2">
              <td scope="col">Купили 1 уровень:</td>
              <td scope="col">{firstLevelPayment}</td>
            </tr>
            <tr className="mb-2 mt-2">
              <td scope="col">Из них бесплатно по скидке VIP:</td>
              <td scope="col">{firstLevelFree}</td>
            </tr>
            <tr className="mb-2 mt-2">
              <td scope="col">Купили полную версию всего:</td>
              <td scope="col">{fullGamePayment}</td>
            </tr>
            <tr className="mb-2 mt-2">
              <td scope="col">На 30 дней:</td>
              <td scope="col">{fullGamePayment30}</td>
            </tr>
            <tr className="mb-2 mt-2">
              <td scope="col">На 90 дней:</td>
              <td scope="col">{fullGamePayment90}</td>
            </tr>
            <tr className="mb-2 mt-2">
              <td scope="col">На 365 дней:</td>
              <td scope="col">{fullGamePayment365}</td>
            </tr>
            <tr className="mb-2 mt-2">
              <td scope="col">Из них всех бесплатно по скидке VIP:</td>
              <td scope="col">{fullGameFree}</td>
            </tr>
            <tr className="mb-2 mt-2">
              <td scope="col">Сумма выручки:</td>
              <td scope="col">{cash}&nbsp;р.</td>
            </tr>
            </tbody>
          </Table>
        </CardContent>
      </Card>}

      {activeTab === 'persons' && <div>
        <Card className="p-2 my-3">
          <CardTitle>Участники</CardTitle>
          <Label>Даты регистрации:</Label>
          <div className="flex flex-wrap gap-2 mb-3 items-center">
            <div className="flex gap-2 items-center">
              <Label>с</Label>
              <Input value={personsFilter.dateStart || ''}
                     onChange={e => setPersonsFilter({...personsFilter, dateStart: e.target.value})} type="date"
                     className="mr-3"/>
            </div>
            <div className="flex gap-2 items-center">
              <Label>по</Label>
              <Input value={personsFilter.dateEnd || ''}
                     onChange={e => setPersonsFilter({...personsFilter, dateEnd: e.target.value})} type="date"
                     className="mr-3"/>
            </div>
            <div className="flex gap-2 items-center">
              <Label>Уровень (или игра не начата)</Label>
              <Select value={`${personsFilter.level}`} onValueChange={(val) => {
                setPersonsFilter({...personsFilter, level: +val})
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Все"/>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="-1">Все</SelectItem>
                  <SelectItem value="0">Игра не начата</SelectItem>
                  {[...Array(10)].map((e, i) => <SelectItem key={i + 1}
                                                            value={`${i + 1}`}>Уровень {i + 1}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 items-center">
              <Label>Наличие VIP-статуса</Label>
              <Select value={`${personsFilter.isVip}`} onValueChange={(val) => {
                setPersonsFilter({...personsFilter, isVip: +val})
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Все"/>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="-1">Все</SelectItem>
                  <SelectItem value="1">Есть VIP</SelectItem>
                  <SelectItem value="0">Нет VIP</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 items-center">
              <Input id="isVip" type="checkbox" checked={personsFilter.firstLevel}
                     onChange={e => setPersonsFilter({...personsFilter, firstLevel: e.target.checked})}
                     className="mr-3 h-4 w-4"/>
              <Label htmlFor="isVip">Приобретён 1 уровень</Label>
            </div>
            <div className="flex gap-2 items-center">
              <Input id="isVip" type="checkbox" checked={personsFilter.fullGame}
                     onChange={e => setPersonsFilter({...personsFilter, fullGame: e.target.checked})}
                     className="mr-3 h-4 w-4"/>
              <Label htmlFor="isVip">Приобретена полная версия</Label>
            </div>
            <div className="flex gap-2 items-center">
              <Input id="isVip" type="checkbox" checked={personsFilter.notVisited}
                     onChange={e => setPersonsFilter({...personsFilter, notVisited: e.target.checked})}
                     className="mr-3 h-4 w-4"/>
              <Label htmlFor="isVip">Ещё не заходил в игру</Label>
            </div>
            <Button className="mt-3" variant="outline" onClick={clearPersonsFilter}>Очистить фильтр</Button>
          </div>
        </Card>
        {personsLoading ? <LoadingSpinner size="large"/> : persons.length === 0 ? <p>
          Нет пользователей
        </p> : <>
          {persons.map(person => <Card className="mb-2 relative" key={person.telegram_id}>
            <span onClick={() => {
              const conf = confirm(`Вы уверены, что хотите удалить пользователя ${person.nickname || person.username}?`);
              if (conf) {
                removeUser(person.telegram_id).then();
              }
            }} className="absolute right-2 top-2">Удалить</span>
            <details className="absolute left-20 top-2 bg-white">
              <summary>+ к рассылке</summary>
              <div className="border-2">
              <h3><b>Выберите рассылку</b></h3>
              {mailings.filter(m => m.type === "by_subscriber_list" && !(m.users.find(u => u.user_id === person.telegram_id))).length === 0 ? <p>Нет доступных рассылок</p> : mailings.filter(m => m.type === "by_subscriber_list" && !(m.users.find(u => u.user_id === person.telegram_id)))
                .map(e => <p key={e.id} onClick={() => addUserToMailing(person, e)}>{e.title}</p>)}</div>
            </details>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <div style={{borderRadius: "50%", overflow: "hidden", flexShrink: "0"}} className="w-5 h-5"><img
                    width="100%" alt="photo"
                    src={person.avatar_url || "https://i2.wp.com/vdostavka.ru/wp-content/uploads/2019/05/no-avatar.png?fit=512%2C512&ssl=1"}/>
                </div>
                <div style={{overflow: "hidden"}}>{person.nickname || person.username}</div>
              </CardTitle>
              <CardDescription>Телеграм: <b><u><a href={`https://t.me/${person.username}`}
                                                  target="_blank">@{person.username}</a></u></b>

                {person.is_vip && <b><br/>VIP</b>}
                {person.registrationDate ? <><br/>Дата регистрации: <b>{new Date(person.registrationDate).toLocaleDateString()}</b></> : null}
                {person.visited ? <><br/>
                  Последняя активность: <b>{new Date(person.lastActivityDate).toLocaleDateString()}</b>
                  {person.level === 0 ? <b><br/>Игра не начата</b> :
                      <><br/>Текущий уровень: <b>{person.level}</b></>}
                  {person.level !== 0 && <><br/>Кол-во дней текущего уровня: <b>{person.progressDays}</b></>}
                  {person.firstLevelUnlocked && <b><br/>Приобретён 1 уровень</b>}
                  {person.allLevelsUnlocked && <b><br/>Приобретена подписка на полную версию {person.fullGameEndDate ? `${new Date(person.fullGameEndDate).toLocaleDateString()}` : "бессрочно"} </b>}
                </> : <b><br/>Ещё не заходил(а) в игру</b>}

              </CardDescription>
            </CardHeader>
          </Card>)}
        </>}
      </div>}

      {activeTab === 'mailings' && <div>
        <Card className="p-2 my-3">
          <CardTitle>Рассылки</CardTitle>
        </Card>
        <Button className="mt-3 mb-3"
                variant="outline"
                onClick={() => setShowMailingModal(true)}>
          Добавить рассылку
        </Button>

        {personsLoading ? <LoadingSpinner size="large"/> : mailings.length === 0 ? <p>
          Нет рассылок
        </p> : <>

          {mailings.map(mailing => <Card className="mb-2 relative" key={mailing.id}>
            <span onClick={() => {
              const conf = confirm(`Вы уверены, что хотите удалить рассылку ${mailing.title}`);
              if (conf) {
                removeMailing(mailing.id).then();
              }
            }} className="absolute right-2 top-2">Удалить</span>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <div style={{overflow: "hidden"}}>{mailing.title}</div>
              </CardTitle>
              <div>
                <div className="flex gap-2 justify-end">
                  <Label htmlFor={`active${mailing.id}`}>Включить/выключить</Label>
                  <Input className="w-4 h-4" onChange={(e) => mailingActivate(mailing, e.target.checked)}
                         id={`active${mailing.id}`} type="checkbox" checked={mailing.is_active} />
                </div>
                Тип: <b>{mailing.type === "by_subscriber_list" ?
                "По списку участников" : "По событию"}</b>
                {mailing.type === "by_subscriber_list" ? <>
                  <br/>Старт: <b>{new Date(mailing.start_date).toLocaleString()}</b>
                  <details>
                    <summary><b>Список
                      участников ({mailing.users.length})</b></summary>
                    {mailing.users.length === 0 ? <p>Нет участников</p> : <ul className="ml-2" style={messagesLoading ? {filter: "blur(5px)"} : {}}>
                      {mailing.users.map((u) => <li className="flex flex-wrap" style={{borderBottom: "1px solid #dbdee2"}} key={`${mailing.id}${u.user_id}`}>
                        <span className="mr-2">{u.nickname || u.username}</span>
                        <span>@{u.username}</span>
                        <button className="text-gray-600 ml-2" onClick={() => removeUserFromMailing(u, mailing)}>-Исключить</button>
                      </li>)}
                    </ul>}
                    <p><i className="text-red-500">Чтобы добавить участника нажмите "+ к рассылке" во вкладке "Участники"</i></p>
                  </details>
                </> : <>
                  <br/>Событие: <b>{mailing.trigger === "registration" ? "Регистрация" :
                  mailing.trigger === "first_level_purcash" ? "Приобретение 1 уровня" :
                    "Приобретение полной версии"}</b><br/>
                </>}
                Периодичность отправки: <b>{mailing.period === 24 ? "Раз в сутки" :
                  mailing.period === 1 ? "Каждый час" :
                    "Раз в неделю"}</b>
                <details>
                  <summary><b>Сообщения ({mailing.messages.length})</b></summary>
                  {mailing.messages.length === 0 ? <p>В рассылке нет сообщений</p> : <ul className="ml-2" style={messagesLoading ? {filter: "blur(5px)"} : {}}>
                    {mailing.messages.map((m, i) => <li style={{borderBottom: "1px solid #dbdee2"}}
                                                        key={m.id}><b>{m.order}.</b> {m.text.slice(0,25)}...
                      <p className="text-right">|<button onClick={() => {
                        setMailingMessage({...m});
                        setShowMailingMessageEdit(true);
                      }}>Изменить</button>|
                      <button onClick={() => {
                        if (messagesLoading) return;
                        if (confirm(`Вы уверены что хотите удалить сообщение "${m.text.slice(0,25)}..." из рассылки "${mailing.title}"?`)) {
                          deleteMessage(mailing, m);
                        }
                      }}>Удалить</button>|{i > 0 && <b onClick={() => changeOrder(mailing, m, -1)} className="px-3">↑</b>}
                      {i < mailing.messages.length - 1 && <b onClick={() => changeOrder(mailing, m, 1)} className="px-3">↓</b>}</p></li>)}
                  </ul>}
                  <Button onClick={() => {setMailingMessage({...mailingMessage, mailing_id: mailing.id, order: mailing.messages.length + 1}); setShowMailingMessageAdd(true)}} className="ml-2 mt-2">Добавить сообщение</Button>
                </details>

              </div>
            </CardHeader>
          </Card>)}

        </>}

        {showAddMailingModal && <>
          <Dialog open={showAddMailingModal} onOpenChange={(open) => !open && setShowMailingModal(false)}>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-auto" >
              <DialogHeader>
                <DialogTitle>Создание рассылки</DialogTitle>
                <DialogDescription>
                  Сообщения можно добавить в рассылку после её создания
                </DialogDescription>
              </DialogHeader>
              <div>
                <Label htmlFor="title" className="mt-2">Название рассылки</Label>
                <Input
                  id="title"
                  value={mailingTitle}
                  onChange={(e) => setMailingTitle(e.target.value)}
                  placeholder="Введите название рассылки"
                />

                <Label htmlFor="type" className="mt-2">Тип рассылки</Label>
                <Select
                  value={mailingType}
                  onValueChange={(value) => setMailingType(value)}
                >
                  <SelectTrigger className="pl-3" id="type">
                    <SelectValue placeholder="По списку участников"/>
                  </SelectTrigger>
                  <SelectContent className="pl-3">
                    <SelectItem value="by_subscriber_list">По списку участников</SelectItem>
                    <SelectItem value="by_trigger">По событию</SelectItem>
                  </SelectContent>
                </Select>

                {mailingType === "by_trigger" && <>
                  <Label htmlFor="trigger" className="mt-2">Событие начала рассылки</Label>
                  <Select
                    value={mailingTrigger}
                    onValueChange={(value) => setMailingTrigger(value)}
                  >
                    <SelectTrigger className="pl-3" id="trigger">
                      <SelectValue placeholder="Выберите событие"/>
                    </SelectTrigger>
                    <SelectContent className="pl-3">
                      <SelectItem value="-" disabled={true}>Выберите событие</SelectItem>
                      <SelectItem value="registration">Регистрация</SelectItem>
                      <SelectItem value="first_level_purchase">Приобретение 1 уровня</SelectItem>
                      <SelectItem value="full_game_purchase">Приобретение полной версии (первое<br/> приобретение на любой срок)</SelectItem>
                    </SelectContent>
                  </Select>
                </>
                }
                {mailingType === "by_subscriber_list" && <>
                  <p>Добавить участников для рассылки можно после её создания</p>
                  <Label htmlFor="startDate" className="mt-2">Дата начала рассылки</Label>
                  <Input
                    id="startDate"
                    type="datetime-local"
                    value={mailingStartDate}
                    onChange={(e) => setMailingStartDate(e.target.value)}
                  />
                </>}
                <Label htmlFor="period" className="mt-2">Периодичность отправки</Label>
                <Select
                  value={`${mailingPeriod}`}
                  onValueChange={(value) => setMailingPeriod(+value)}
                >
                  <SelectTrigger className="pl-3" id="period">
                    <SelectValue placeholder="Каждые сутки"/>
                  </SelectTrigger>
                  <SelectContent className="pl-3">
                    <SelectItem value="1">Каждый час</SelectItem>
                    <SelectItem value="24">Каждые сутки</SelectItem>
                    <SelectItem value={`${24 * 7}`}>Каждую неделю</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={addMailing}>Сохранить</Button>
            </DialogContent>
          </Dialog>
        </>}

        {showMailingMessageAdd && <>
        <Dialog open={showMailingMessageAdd} onOpenChange={(open) => {
          if (!open) {
            setShowMailingMessageAdd(false);
            setMailingMessage({
              id: null,
              mailing_id: null,
              text: "",
              order: 0,
              image_link: null,
              video_link: null,
            })
          }
        }}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-auto">
            <DialogHeader>
              <DialogTitle>Добавление сообщения</DialogTitle>
              <DialogDescription>
                в рассылку "{mailings.find(m => m.id === mailingMessage.mailing_id)?.title}"
              </DialogDescription>
            </DialogHeader>
            <div>
              <Label htmlFor="text" className="mt-2">Текст сообщения</Label>
              <Textarea
                id="text"
                value={mailingMessage.text}
                onChange={(e) => setMailingMessage({...mailingMessage, text: e.target.value})}
                placeholder="Введите текст сообщения"
              />
              <Label htmlFor="file" className="block mt-2">Видео или изображение (не обязательно)</Label>
              {mailingMessage.video_link ? <>
                <video controls width="150">
                  <source src={"/uploads/" + mailingMessage.video_link} type={`video/${mailingMessage.video_link.split(".").reverse()[0]}`}/>
                </video>
                <button onClick={() => setMailingMessage({...mailingMessage, video_link: null})}>Удалить видео</button>
              </> : mailingMessage.image_link ?
                <>
                  <img width={150} src={"/uploads/" + mailingMessage.image_link} alt="изображение"/>
                  <button onClick={() => setMailingMessage({...mailingMessage, image_link: null})}>Удалить изображение
                  </button>
                </> :
                <>
                  <Input type="file" onChange={handleFileChange} accept="image/*, video/*"/>
                </>}
            </div>
            <Button onClick={() => addMessageToMailing(mailings.find(m => m.id === mailingMessage.mailing_id))}>Сохранить</Button>
          </DialogContent>
        </Dialog>
        </>}

        {showMailingMessageEdit && <>
          <Dialog open={showMailingMessageEdit} onOpenChange={(open) => {
            if (!open) {
              setShowMailingMessageEdit(false);
              setMailingMessage({
                id: null,
                mailing_id: null,
                text: "",
                order: 0,
                image_link: null,
                video_link: null,
              })
            }
          }}>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-auto">
              <DialogHeader>
                <DialogTitle>Добавление сообщения</DialogTitle>
                <DialogDescription>
                  в рассылку "{mailings.find(m => m.id === mailingMessage.mailing_id)?.title}"
                </DialogDescription>
              </DialogHeader>
              <div>
                <Label htmlFor="text" className="mt-2">Текст сообщения</Label>
                <Textarea
                  id="text"
                  value={mailingMessage.text}
                  onChange={(e) => setMailingMessage({...mailingMessage, text: e.target.value})}
                  placeholder="Введите текст сообщения"
                />
                <Label htmlFor="file" className="block mt-2">Видео или изображение (не обязательно)</Label>
                {mailingMessage.video_link && mailingMessage.video_link !== "del" ? <>
                  <video controls width="150">
                    <source src={"/uploads/" + mailingMessage.video_link} type={`video/${mailingMessage.video_link.split(".").reverse()[0]}`}/>
                  </video>
                  <button onClick={() => setMailingMessage({...mailingMessage, video_link: "del"})}>Удалить видео</button>
                </> : mailingMessage.image_link && mailingMessage.image_link !== "del" ?
                  <>
                    <img width={150} src={"/uploads/" + mailingMessage.image_link} alt="изображение"/>
                    <button onClick={() => setMailingMessage({...mailingMessage, image_link: "del"})}>Удалить изображение
                    </button>
                  </> :
                  <>
                    <Input type="file" onChange={handleFileChange} accept="image/*, video/*"/>
                  </>}
              </div>
              <Button onClick={() => editMessage(mailings.find(m => m.id === mailingMessage.mailing_id))}>Сохранить</Button>
            </DialogContent>
          </Dialog>
        </>}
      </div>
      }

    </div>
  );
}