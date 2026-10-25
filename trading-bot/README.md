# Trading Bot

A moving-average trading bot. It can **replay the past** (backtest) and **trade a paper
account** (fake money, real prices) at the broker Alpaca. Real money is switched OFF.

## The files you double-click

| File | What it does |
|---|---|
| `Start Dashboard.bat` | Opens the dashboard in your browser (http://localhost:5195). Two pages: **Backtest** and **Paper trading**. Close its black window to stop it. |
| `Start Paper Trading.bat` | Starts the bot. It checks once a day, 20 minutes before the US market closes (about 21:40 German time), and trades your paper account. Leave its window open. |
| `Run Trading Bot.bat` | The old one-stock backtest in a black window. |

## Paper trading, step by step

1. **Get an Alpaca paper account** (free, just an email) at https://alpaca.markets - sign up, and
   keep the switch at the top of their website on **Paper**.
2. **Get your keys:** on the Alpaca paper dashboard, find "API Keys" and press "Generate".
   You get a *Key* and a *Secret*. The secret is shown only once - copy it straight away.
3. **Put the keys in the `.env` file** in this folder: open it with Notepad, replace
   `paste-your-paper-key-here` and `paste-your-paper-secret-here`, save. Never share this file;
   it is never uploaded to GitHub.
4. Double-click **`Start Paper Trading.bat`** - it says "Connected" and waits for the daily check.
5. Double-click **`Start Dashboard.bat`** and open the **Paper trading** page to watch it.

No account yet? Set `BROKER = "practice"` at the top of `trader.py`: a pretend account on this
computer, nothing to sign up for.

## Settings (top of `trader.py`)

- `MODE` - `"paper"` (default). `"live"` means real money and asks you to type
  `I UNDERSTAND THIS IS REAL MONEY` on start. Live needs a real Alpaca brokerage account,
  which must belong to an adult (18+), and its own LIVE keys in `.env`.
- `STOCKS` - the 10 stocks it watches.
- Safety limits: `MAX_PER_TRADE_PCT` (10% of the account per buy), `MAX_DAILY_LOSS_PCT`
  (3% - no trading for the rest of the day), `MAX_TOTAL_LOSS_PCT` (20% - the bot shuts down),
  `STOP_LOSS_PCT` (15% - a real stop-loss order at Alpaca on every buy, works even while the
  bot is closed).
- The red **STOP** button on the dashboard cancels all orders and stops the bot
  (tick "Also sell everything" to sell too).

## Costs (`costs.py`)

Every result is after Alpaca's fees, German tax (26.375% above the 1,000 EUR allowance per year)
and the 1.5% euro-to-dollar conversion. Looked up 25 Oct 2026 - check them again before going live.

## Files the bot writes (folder `data/`)

`trading_log.csv` (every decision and trade - also on the dashboard), `state.json` (what the
bot bought and when it started), `equity.csv` (account value per day). Delete `data/` to start over.
