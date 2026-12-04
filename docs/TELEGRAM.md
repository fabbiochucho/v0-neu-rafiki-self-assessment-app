# Setting up NeuRafiki on Telegram

People can ask questions in a Telegram chat. Answers come only from approved sources, as on the Ask page. No screenings happen on Telegram, and the conversation is not stored: only which chat belongs to which account.

Until the three settings below exist, the channel is off: nothing is sent and the Account page shows no Telegram card.

## 1. Create the bot (owner, about 5 minutes)

1. In Telegram, open a chat with **@BotFather** (blue tick) and send `/newbot`.
2. Give it a name (for example `NeuRafiki`) and a username ending in `bot` (for example `NeuRafikiBot`).
3. BotFather replies with a **token**. Treat it like a password: anyone who has it controls the bot. Don't paste it into chat, email or the repo.
4. Still in BotFather: `/setprivacy` > choose the bot > **Enable**. The bot only works in private chats, and this stops it reading group messages.

## 2. Add three settings in Vercel (owner)

Project > Settings > Environment Variables, **Production** only:

| Name | Value |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | the token from BotFather |
| `TELEGRAM_BOT_USERNAME` | the bot's username, without `@` |
| `TELEGRAM_WEBHOOK_SECRET` | a long random string you make up (32 or more letters and numbers, no spaces) |

Mark the token and the secret as **Sensitive**. Then redeploy (Deployments > latest > Redeploy) so the site picks them up.

## 3. Connect the bot to the site (staff, one click)

1. Sign in to `/staff/health`. The line "Telegram bot" should show as set.
2. Click **Connect Telegram bot**. It tells Telegram where to send messages and which secret to send with them. The audit log records it as `telegram.connect`.
3. "Telegram bot connected." means it worked. "Telegram refused the request" means the token is wrong.

Do this again whenever the site's address or the secret changes.

## 4. Switch Ask on

Telegram is offered only to people who have Ask (`ai.ask`) switched on, on `/staff/features`. Ask should stay off until the level 1 and 2 tests pass on `/staff/knowledge`.

## 5. Try it

1. Sign in to NeuRafiki, open **Account**, and choose **Link Telegram**. You get a code that works once, for 10 minutes.
2. Send the bot `/link CODE` (or use the link on the page).
3. Send a question. Send `/stop` to unlink.

## If something is wrong

| What you see | Likely cause |
| --- | --- |
| No Telegram card on the Account page | One of the three settings is missing, the site wasn't redeployed, or Ask is off for that person |
| The bot never answers | Step 3 wasn't done, or the secret changed after it was done |
| "This chat isn't linked..." | The code expired or was already used: get a new one |
| The bot says it has no approved answer | Working as designed: no approved source covers the question |

## Changing or switching off

- **New token or secret** (for example if one leaked): BotFather `/revoke` gives a new token. Update Vercel, redeploy, and repeat step 3.
- **Switch off**: delete `TELEGRAM_BOT_TOKEN` in Vercel and redeploy. Links people made are kept; people can remove theirs with `/stop` or on the Account page.

## What Telegram receives

Telegram (a separate company) carries the questions people type and the answers. It is listed in the privacy policy and the DPA register. Notices sent to a linked chat never carry health details.
