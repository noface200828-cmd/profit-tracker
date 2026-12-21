#!/bin/bash
# Abre Profit Tracker en el Mac con doble clic: instala y compila solo si hace falta.
# Para cerrarla, cierra esta ventana de Terminal.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"
PORT="${PORT:-3000}"
URL="http://localhost:$PORT"

falla() { echo; echo "✗ $1"; read -r -p "Pulsa Intro para cerrar."; exit 1; }

# Si ya está en marcha, basta con abrir el navegador (la base de datos local solo admite un proceso).
if curl -s -o /dev/null --max-time 3 "$URL/login"; then open "$URL"; exit 0; fi

command -v node >/dev/null || falla "Falta Node.js 22 o superior: https://nodejs.org"
[ -f .env.local ] || falla "Falta el archivo .env.local (copia .env.example y rellénalo)."

# Huella del código: si no ha cambiado desde la última vez, se salta la instalación y la compilación.
HUELLA=$(find src public drizzle package-lock.json next.config.ts tsconfig.json -type f -print0 | sort -z | xargs -0 shasum | shasum | cut -d' ' -f1)
if [ "$(cat .next/huella 2>/dev/null)" != "$HUELLA" ]; then
  echo "Versión nueva: preparando la app (un minuto, solo la primera vez)…"
  npm install --no-audit --no-fund || falla "No se pudieron instalar las dependencias."
  npm run build || falla "No se pudo compilar la app."
  echo "$HUELLA" > .next/huella
fi

(for _ in $(seq 1 60); do
  curl -s -o /dev/null --max-time 2 "$URL/login" && { open "$URL"; break; }
  sleep 0.5
done) &
echo "Profit Tracker en $URL — cierra esta ventana para apagarla."
exec npx next start -p "$PORT" -H 127.0.0.1
