const fs = require('fs');
const file = '/var/www/TelegramProfileSync/server/telegram/bot.ts';
let code = fs.readFileSync(file, 'utf8');

if (!code.includes('"web"') && !code.includes("'web'")) {
  const webCommand = `
    // Команда для получения ссылки на веб-версию игры
    this.bot.command('web', async (ctx) => {
      try {
        const userId = ctx.from?.id;
        const username = ctx.from?.username || '';
        if (!userId) return;

        const webUrl = 'https://bog-distsipliny.ru/game?auth_tg_id=' + userId + '&username=' + encodeURIComponent(username);

        await ctx.reply(
          '🎮 *Веб-версия «Бог Дисциплины»*\\n\\nНажмите кнопку ниже, чтобы открыть игру в обычном браузере:',
          {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard([
              [Markup.button.url('🌐 Открыть в браузере', webUrl)]
            ])
          }
        );
      } catch (err) {
        console.error('Ошибка команды /web:', err);
      }
    });
`;

  // Ищем bot.start или bot.command в методах
  if (code.includes('this.bot.start(')) {
    code = code.replace(/(this\.bot\.start\([\s\S]*?\}\);)/, '$1\n' + webCommand);
  } else if (code.includes('bot.start(')) {
    code = code.replace(/(bot\.start\([\s\S]*?\}\);)/, '$1\n' + webCommand);
  } else {
    // Если bot.start не найден, вставляем в конец конструктора
    code = code.replace(/(constructor\(\)\s*\{[\s\S]*?)(this\.botUsername =)/, '$1' + webCommand + '\n    $2');
  }

  fs.writeFileSync(file, code, 'utf8');
  console.log('Команда /web успешно встроена в bot.ts');
} else {
  console.log('Команда /web уже присутствует в bot.ts');
}
