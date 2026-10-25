# Trading Bot (pretend money only)

A moving-average backtest: it replays the last 2 years of a stock's daily prices,
buys when the price is more than 2% under its 20-day average and sells when it is
more than 2% over it. No broker, no real money - $10,000 of pretend cash.

**To run it:** double-click `Run Trading Bot.bat`. Results show in the black window,
the chart opens in its own window and is saved as `chart.png`.

**To change the settings:** open `bot.py` in Notepad (right-click -> Open with -> Notepad),
change the lines under `SETTINGS` at the top, save, and double-click the .bat again.

Trades happen at that day's closing price, whole shares only, one position at a time.
Anything still held on the last day is counted at the last price.
