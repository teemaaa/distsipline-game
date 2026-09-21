
import { useUser } from "@/contexts/UserContext";
import LoadingSpinner from "@/components/ui/loading-spinner";

export default function DashboardPage() {
  const { user, isLoading } = useUser();

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-12">
        <LoadingSpinner size="large" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold text-gray-800 mb-2">User Not Found</h2>
        <p className="text-gray-600">Unable to load user data.</p>
      </div>
    );
  }

  return (
    <div className="py-4">
      <div className="bg-white rounded-xl shadow-sm p-6 mb-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-48 bg-gradient-to-b from-primary/10 to-transparent"></div>
        <h2 className="text-lg font-semibold mb-4">Добро пожаловать, {user.nickname || user.username}!</h2>
        <div className="prose prose-sm max-w-none text-gray-600">
          <p className="mb-4">
            Добро пожаловать в "Бога Дисциплины" — мир, где привычные «дела на день» превращаются в эпический квест, а каждая поставленная галочка звучит, как звон меча о щит!
          </p>
          <p className="mb-4">
            Представь: ты открываешь карту игры, а там — извилистая тропа уровней, на гребнях которой мерцают медали и редкие артефакты. Шаг за шагом, задачу за задачей, ты прорываешься всё выше, и каждое вовремя выполненное дело вспыхивает салютом на небе прогресса.
          </p>
          <div className="bg-blue-50 p-4 rounded-lg mb-4">
            <h3 className="font-semibold text-blue-900 mb-2">Тебя ждёт:</h3>
            <ul className="space-y-2 text-blue-800">
              <li>🎯 <strong>Тактические дуэли</strong> — ставь цели, рискуй монетами, забирай славу у соперников.</li>
              <li>👥 <strong>Друзья и сообщества</strong> — поддерживайте друг друга мемами‑бафами, устраивайте челлендж‑рейды на сложные задачи.</li>
              <li>🏆 <strong>Дерево достижений</strong> — редкие титулы, уникальные обои и скины профиля за streakи без пропусков.</li>
              <li>📅 <strong>Календарь‑арена</strong> — таймеры тикают, и лишь ты решаешь, станет ли очередной дедлайн твоим трофеем или шрамом.</li>
            </ul>
          </div>
          <p className="text-center font-medium text-primary">
            Сделай первый клик — и пока другие прокрастинируют, ты уже куется в Бога Дисциплины!
          </p>
        </div>
      </div>
    </div>
  );
}
