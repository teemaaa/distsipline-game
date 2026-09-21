/**
 * Эмулятор Telegram WebApp SDK для запуска в обычном браузере
 */
export function initTelegramEnvironment() {
  if (typeof window === 'undefined') return;

  const isInsideTelegram = !!(window as any).Telegram?.WebApp?.initData;

  if (!isInsideTelegram) {
    console.log('[Web Migration] Запуск в браузере. Инициализирован mock Telegram WebApp.');

    const defaultUserId = '8215976670';
    const defaultUsername = 'Backwood_Blunts';

    let storedId = localStorage.getItem('web_user_id');
    let storedUsername = localStorage.getItem('web_username');

    if (!storedId) {
      storedId = defaultUserId;
      storedUsername = defaultUsername;
      localStorage.setItem('web_user_id', storedId);
      localStorage.setItem('web_username', storedUsername);
    }

    const mockUser = {
      id: Number(storedId),
      first_name: 'Web User',
      last_name: '',
      username: storedUsername || 'web_user',
      language_code: 'ru',
      allows_write_to_pm: true
    };

    const mockInitDataUnsafe = {
      query_id: 'web_query_' + Date.now(),
      user: mockUser,
      auth_date: Math.floor(Date.now() / 1000),
      hash: 'mock_hash_for_web_mode'
    };

    const mockInitData = new URLSearchParams({
      query_id: mockInitDataUnsafe.query_id,
      user: JSON.stringify(mockUser),
      auth_date: String(mockInitDataUnsafe.auth_date),
      hash: mockInitDataUnsafe.hash
    }).toString();

    (window as any).Telegram = {
      WebApp: {
        initData: mockInitData,
        initDataUnsafe: mockInitDataUnsafe,
        version: '7.10',
        platform: 'web',
        colorScheme: 'light',
        themeParams: {
          bg_color: '#ffffff',
          text_color: '#000000',
          hint_color: '#707579',
          link_color: '#3390ec',
          button_color: '#3390ec',
          button_text_color: '#ffffff',
          secondary_bg_color: '#f4f4f5'
        },
        isExpanded: true,
        viewportHeight: window.innerHeight,
        viewportStableHeight: window.innerHeight,
        headerColor: '#ffffff',
        backgroundColor: '#ffffff',
        BackButton: {
          isVisible: false,
          onClick: () => {},
          offClick: () => {},
          show: () => {},
          hide: () => {}
        },
        MainButton: {
          text: '',
          color: '#3390ec',
          textColor: '#ffffff',
          isVisible: false,
          isActive: true,
          isProgressVisible: false,
          setText: () => {},
          onClick: () => {},
          offClick: () => {},
          show: () => {},
          hide: () => {},
          enable: () => {},
          disable: () => {}
        },
        HapticFeedback: {
          impactOccurred: () => {},
          notificationOccurred: () => {},
          selectionChanged: () => {}
        },
        ready: () => {},
        expand: () => {},
        close: () => {
          if (window.history.length > 1) {
            window.history.back();
          }
        },
        openLink: (url: string) => window.open(url, '_blank'),
        openTelegramLink: (url: string) => window.open(url, '_blank')
      }
    };
  }
}
