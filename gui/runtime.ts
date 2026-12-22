// Finder не всегда передаёт PATH из терминала. Запускаем только фиксированную
// команду, без профиля оболочки и без подстановки данных из проекта или RPC.
export const runtime = {
  program: "/bin/zsh",
  args: ["-f", "-c", `
    path=(\${(M)path:#/*} /opt/homebrew/bin /usr/local/bin "$HOME/.local/bin"
      "$HOME/.codex/bin" "$HOME"/.nvm/versions/node/v*/bin(N/On)
      /Applications/Codex.app/Contents/Resources /usr/bin /bin)
    for dir in "$path[@]"; do
      if [[ -x "$dir/codex" && -f "$dir/codex" ]]; then
        export PATH="$dir:$PATH"
        exec "$dir/codex" app-server --stdio
      fi
    done
    exit 127
  `],
}
