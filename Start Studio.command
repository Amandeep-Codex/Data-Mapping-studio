#!/bin/zsh
cd "${0:A:h}" || exit 1
if ! command -v node >/dev/null; then
  export NVM_DIR="$HOME/.nvm"
  if [[ -s "$NVM_DIR/nvm.sh" ]]; then
    source "$NVM_DIR/nvm.sh"
  fi
fi
echo 'Starting Data Mapping Studio. Leave this window open. Stop with Control-C.'
node --env-file-if-exists=.env server.js --open
result=$?
if [[ "$result" == 48 ]]; then
  port=$(node --env-file-if-exists=.env -p 'Number(process.env.PORT)||4317' 2>/dev/null)
  if /usr/bin/curl -fsS --max-time 2 "http://127.0.0.1:$port/health" | /usr/bin/grep -q '"service":"data-mapping-studio"'; then
    /usr/bin/open "http://127.0.0.1:$port/dashboard"
    exit 0
  fi
  echo 'Set PORT to a free port in .env and try again.'
fi
if [[ "$result" != 0 && "$result" != 130 && "$result" != 143 ]]; then
  echo 'Live server unavailable. Opening the offline sample dashboard.'
  /usr/bin/open "$PWD/Dashboard.html"
fi
exit "$result"
