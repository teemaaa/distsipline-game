const fs = require('fs');
const file = '/var/www/TelegramProfileSync/client/src/contexts/UserContext.tsx';
let code = fs.readFileSync(file, 'utf8');

if (!code.includes('urlAuthTgId')) {
  const hook = `
    const urlAuthTgId = urlParams.get('auth_tg_id');
    const urlUsername = urlParams.get('username');
    if (urlAuthTgId) {
      localStorage.setItem('web_user_id', urlAuthTgId);
      if (urlUsername) localStorage.setItem('web_username', urlUsername);
      if (window.Telegram?.WebApp?.initDataUnsafe?.user) {
        window.Telegram.WebApp.initDataUnsafe.user.id = Number(urlAuthTgId);
        if (urlUsername) window.Telegram.WebApp.initDataUnsafe.user.username = urlUsername;
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }
`;

  code = code.replace(
    /const urlTelegramId = urlParams\.get\(['"]telegram_id['"]\);/,
    "const urlTelegramId = urlParams.get('telegram_id');\n" + hook
  );

  fs.writeFileSync(file, code, 'utf8');
  console.log('UserContext.tsx успешно пропатчен!');
} else {
  console.log('UserContext.tsx уже содержит авторизацию.');
}
