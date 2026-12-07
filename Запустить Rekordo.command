#!/bin/bash
# Двойной клик: устанавливает зависимости (первый раз) и открывает Rekordo в браузере.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

echo ""
echo "  Rekordo Detail"
echo "  --------------"

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "  Нужен Node.js. Сейчас откроется страница загрузки:"
  echo "  скачай установщик для macOS (LTS), установи и снова дважды кликни этот файл."
  open "https://nodejs.org/en/download"
  echo ""
  read -r -p "  Нажми Enter, чтобы закрыть окно..."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "  Первый запуск: ставлю зависимости (1–3 минуты)..."
  npm install --no-audit --no-fund || { read -r -p "  Ошибка установки. Enter — закрыть."; exit 1; }
fi

echo ""
echo "  Открываю http://localhost:3000"
echo "  Чтобы остановить Rekordo — закрой это окно."
echo ""
(sleep 4; open "http://localhost:3000") &
npm run dev -- --port 3000 --strictPort
