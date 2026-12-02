# Rose

Rose is Zeno's desktop command center. She lives on the Windows PC, addresses you as sir, and keeps her notes in `%APPDATA%\Rose` so an update cannot wipe them.

The window opens on the red core. Say “show me the weather”, “today's news”, “my stocks”, or “show me Vancouver”, or press Ctrl+K. She brings that panel forward and clears it when you say “clear the screen”.

## Install on Windows

1. Download `Rose-Setup-1.0.0.exe` from the GitHub release (or build it below).
2. Run the installer. It adds a Start menu shortcut and a desktop shortcut.
3. Open Rose once. Right-click the taskbar icon and choose **Pin to taskbar**.
4. In the first screen, leave **Open Rose when my PC starts** on if you want her waiting. She can start minimized in the tray. Double-click the tray icon to open her. A single click shows Open, Talk, Check for updates, and Quit.

Closing the window leaves her running. Quit from the tray when you want her off.

## What you set up, in order

You can skip anything. She still takes notes and runs the computer.

1. **Windows microphone.** When she asks, allow the mic. That is the wake word and the tap-to-speak button. [Windows microphone privacy](https://support.microsoft.com/windows/windows-camera-microphone-and-privacy-a83257bc-e990-d54a-d212-b5e41beba857)
2. **Windows location (optional).** She uses it, then falls back to a coarse IP location, and updates when you move. [Location service](https://support.microsoft.com/windows/windows-location-service-and-privacy-3a8eee0a-754e-4c92-aa6e-6e8fb5e8c6c2)
3. **Ollama, the free local brain.** Install from [ollama.com](https://ollama.com). The wizard downloads a small Whisper model and can pull `llama3.2`, `moondream`, and `nomic-embed-text`. Meta's Muse Glimmer is used only if an Ollama weight exists (`ollama pull` of that name). The Meta HTTP API stays off until you enable the stub in API Keys. Leave Ollama running.
4. **Groq, free and fast.** Create a key at [console.groq.com](https://console.groq.com) (no card). Paste it in Settings. Good for chat and for clearer dictation.
5. **Google AI Studio, free Gemini.** Create a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Paste it in Settings. This is the best free model for hard questions, code, and "what do you see".
6. **OpenRouter and Cloudflare, optional extras.** [openrouter.ai/keys](https://openrouter.ai/keys) (50 free requests a day, shared). Cloudflare Workers AI needs an account id and token from [dash.cloudflare.com](https://dash.cloudflare.com). Both are fallbacks.
7. **Voice.** Spoken replies use Microsoft Edge's free Aria neural voice. No key. Pick Jenny or Sonia in Settings if you prefer. ElevenLabs and OpenAI are paid and stay off until you select them and set a budget.
8. **Google Calendar, when you want it.** Create an OAuth desktop client in [Google Cloud Console](https://console.cloud.google.com/apis/credentials), enable the Calendar API, and paste the client id and secret. She reads every calendar on the account, including ones you share, and will not edit an event you do not organize.
9. **Supabase, for the phone and a new computer.** Free project at [supabase.com](https://supabase.com). Run `supabase/schema.sql` in the SQL editor. Paste the project URL and anon key in Settings and sign in. Turn off public sign-ups after your account exists. A new PC: install Rose, sign in, and your memory, tasks, agents, and growth notes come back. Keys come back only if you set a recovery passphrase.
10. **GitHub, for the installer and for updates.** Create a repository and push this project. In the repo, Actions is allowed to write contents (the workflow already requests that). Push a tag such as `v1.0.0`. `.github/workflows/release.yml` runs `electron-builder` and publishes `Rose-Setup-<version>.exe` plus the `latest.yml` file `electron-updater` reads. Then put the GitHub owner and repo name in Settings so the installed app can see that release. A personal access token is only needed if Rose herself should open improvement pull requests. You still click **Update**. She never installs it herself. Windows SmartScreen will warn until the installer is code-signed; that certificate is separate and optional.
11. **Tavily or Brave, optional research keys.** DuckDuckGo and Wikipedia work with no key. [tavily.com](https://tavily.com) and [brave.com/search/api](https://brave.com/search/api) are optional.

Mistral's free Studio mode is not a general API. Leave it blank.

Phone calls and texts (Twilio) are off. Email sending is off. You can still open webmail. A car connector is only a slot (`shared/vehicle.ts`). Tesla, CarPlay, and Android Auto are not connected.

## Build from source

```bash
npm install
npm test
npm run dev
```

Dev server: [Rose](http://127.0.0.1:43123)

Windows installer from Windows, or from Linux if Wine is installed:

```bash
npm run dist:win
```

The setup file is `release/Rose-Setup-1.0.0.exe`. On Linux without Wine, push a version tag and let GitHub Actions build it.

```bash
npm run dist:mac   # on a Mac, later
```

## How she behaves

- The camera is off until you turn it on. She never switches it on herself. While it is on, “take a look” is one look. Frames are not saved. A cloud vision model sees a picture only if you ask, or the scene changes, and only while the free quota allows.
- Short chores (summarize, draft, rephrase, outline) go to a worker so she stays free. Two workers at a time. A tidy note gets a smaller token and time budget than a draft. They retire when finished. A chore she should repeat stays on the Agents page. They cannot touch messaging apps or protected files, and anything destructive still waits for you.
- If you tell her to do something, she does it. If she suggests it, she asks. That rule is fixed.
- Discord, Telegram, WhatsApp, Signal, Slack, Teams, Messenger, Skype, iMessage, Phone Link, Steam chat, and their websites are blocked in code. She cannot remove that list.
- She does not join Zoom, Meet, or any client call.
- While she drives the mouse you see a red highlight and a status line. **Ctrl+Shift+X** or **Stop** aborts. Esc is not stolen all day; the stop hotkey is Ctrl+Shift+X. **Ctrl+Alt+R** focuses her and starts a talk.
- Your night shift is 10:30 PM to 6:30 AM. Quiet hours are 7:00 AM to 3:00 PM. She plans personal work in the open window and stays quiet on shift unless you speak.
- Model choice and why: `docs/model-routing.md`. The Usage page shows what she has learned.
- Growth is the interview, habits, check-ins, and conversation prep. It shares goals with Business & Wealth. That coaching is practical, not licensed financial advice.
- Dashboard mode and always-on-top are in Settings. The window remembers its monitor. If that monitor is gone, she opens on the one that is left.

## Data and updates

Everything you type lives in `%APPDATA%\Rose` (`~/.config/Rose` on Linux). The installer does not delete it. Before an update she copies `rose-state.json` and `secrets.bin`. If the new version does not finish starting, the next launch restores the copy.

Publishing a release is described in `docs/self-improvement.md`.
