# Codex Pulse

See how much Codex usage you have left and when your limits reset, right in the **OpenCode Desktop** sidebar on macOS.

```sh
opencode plugin add github:kennardy/opencode-codex-pulse
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/dark.png">
  <img src="docs/light.png" width="544" alt="Codex Pulse showing 63% of the weekly limit remaining, the next reset time, and one banked reset">
</picture>

## Installation

1. Install [OpenCode Desktop and the v2 CLI](https://opencode.ai/docs/) and [Codex CLI](https://developers.openai.com/codex/cli/). Run `codex login` and sign in with ChatGPT.
2. Run the command above. OpenCode installs the plugin from GitHub and adds it to your global configuration.
3. In OpenCode Desktop, open **Settings → Extensions → Plugins** and allow **Codex Pulse** to run local processes. The card appears at the bottom of the sidebar.

Tested with OpenCode 2.6.7 (GUI contract 1.23) and Codex CLI 0.178.0. The interface follows your OpenCode language setting and supports English and Russian, with English as the fallback.

If `opencode --version` reports 1.x or your shell can't find `opencode`, use the CLI bundled with the macOS app:

```sh
/Applications/OpenCode.app/Contents/Resources/opencode-cli plugin add github:kennardy/opencode-codex-pulse
```

## Reading the card

- **The ring and percentage** show your remaining usage. If you have multiple limits, the card shows the lowest remaining percentage. You'll see a warning when it drops below 10%.
- **Hover** for a countdown in seconds and the exact reset time in your time zone.
- **Click** to see your plan, all usage windows, and any banked resets. The badge on the icon shows how many resets you have.

Codex Pulse refreshes every five minutes and when a usage window resets. Click the refresh icon to check sooner.

## Banked resets

A banked reset lets you restore eligible limits before the next scheduled reset. [OpenAI determines eligibility and expiration](https://help.openai.com/en/articles/20001498-how-banked-resets-work-in-codex).

Click **Use reset…** to review the selected reset and its expiration date. **Cancel** has focus by default. The dialog expires after one minute. Only **Use 1 reset** authorizes the request, and **you can't undo it**.

<img src="docs/reset.gif" width="514" alt="A sample confirmation dialog followed by a green checkmark when Codex confirms the reset">

Codex Pulse checks the account and selected reset again before submitting. If Codex provides only a count, the plugin hides the button. If the outcome is unclear, check your usage history in Codex. The plugin never retries a reset automatically.

All screenshots and animations use simulated data.

## Permissions and privacy

Codex Pulse requests the `process` permission to run `codex app-server --stdio` through `/bin/zsh -f`. Codex CLI handles communication with OpenAI using your existing sign-in. You don't need a separate API key.

The plugin keeps usage data and reset IDs in memory. It saves only a key for the last low-usage warning to avoid duplicate alerts.

If the card shows **Unavailable**, check `codex --version` and `codex login status`. The plugin looks for Codex in `PATH`, the standard Homebrew directories, `~/.local/bin`, `~/.codex/bin`, `~/.nvm/versions/node`, and the Codex app bundle.

## Update

```sh
opencode plugin update github:kennardy/opencode-codex-pulse
```

## Uninstall

```sh
opencode plugin remove github:kennardy/opencode-codex-pulse
```

## Development

- `npm test` requires Node.js 22.15+ with `node:module.registerHooks`. The tests simulate the Codex protocol and never access your account.
- `npm run typecheck` requires `tsc` on your `PATH` and the plugin types bundled with `/Applications/OpenCode.app`.

## License

[MIT](LICENSE). Codex Pulse is an independent project. The OpenAI, Codex, and OpenCode names and logos belong to their respective owners. The license covers the code and grants no trademark rights.
