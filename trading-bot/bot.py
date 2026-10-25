# =====================================================================
#  SIMPLE TRADING BOT - PRETEND MONEY ONLY
#  No broker, no real money. It replays the last few years of prices
#  and shows what WOULD have happened (a "backtest").
# =====================================================================

# ---------------- SETTINGS - change these freely ---------------------
STOCK = "AAPL"          # the stock's ticker symbol, e.g. "MSFT", "TSLA", "NVDA"
AVERAGE_DAYS = 20       # how many days the moving average looks back
THRESHOLD = 2.0         # in percent: buy this far BELOW the average, sell this far ABOVE
STARTING_CASH = 10000   # pretend dollars to start with
YEARS = 2               # how many years of history to test on
# ---------------------------------------------------------------------

import sys
import warnings
from datetime import datetime, timedelta

warnings.filterwarnings("ignore")  # hide technical warnings from the libraries

import matplotlib.pyplot as plt
import yfinance as yf


def get_prices():
    # Fetch a little extra history before the test window, so the average
    # is already worked out on the very first day of the test.
    end = datetime.now()
    start = end - timedelta(days=365 * YEARS)
    warmup = start - timedelta(days=AVERAGE_DAYS * 2 + 30)

    data = yf.Ticker(STOCK).history(start=warmup, end=end, auto_adjust=True)
    if data.empty:
        sys.exit(f"Could not get any prices for '{STOCK}'. Check the ticker symbol and your internet connection.")

    prices = data[["Close"]].copy()
    prices["Average"] = prices["Close"].rolling(AVERAGE_DAYS).mean()
    prices = prices[prices.index >= start.strftime("%Y-%m-%d")].dropna()
    if len(prices) < 2:
        sys.exit("Not enough price history to run the test.")
    return prices


def backtest(prices):
    cash = STARTING_CASH
    shares = 0
    trades = []  # (date, "BUY"/"SELL", price, shares)

    for date, row in prices.iterrows():
        price, average = row["Close"], row["Average"]
        gap = (price - average) / average * 100  # % above (+) or below (-) the average

        if shares == 0 and gap < -THRESHOLD:
            # BUY as many whole shares as the cash allows
            to_buy = int(cash // price)
            if to_buy > 0:
                shares = to_buy
                cash -= shares * price
                trades.append((date, "BUY", price, shares))

        elif shares > 0 and gap > THRESHOLD:
            # SELL everything
            cash += shares * price
            trades.append((date, "SELL", price, shares))
            shares = 0

    last_price = prices["Close"].iloc[-1]
    final_balance = cash + shares * last_price
    return trades, final_balance, shares


def buy_and_hold(prices):
    first, last = prices["Close"].iloc[0], prices["Close"].iloc[-1]
    shares = int(STARTING_CASH // first)
    leftover = STARTING_CASH - shares * first
    return leftover + shares * last


def show_results(prices, trades, final_balance, still_holding):
    hold_balance = buy_and_hold(prices)
    bot_pct = (final_balance / STARTING_CASH - 1) * 100
    hold_pct = (hold_balance / STARTING_CASH - 1) * 100
    first_day = prices.index[0].strftime("%d %b %Y")
    last_day = prices.index[-1].strftime("%d %b %Y")

    print()
    print("=" * 56)
    print(f"  BACKTEST: {STOCK}   {first_day} -> {last_day}")
    print(f"  Rule: buy {THRESHOLD}% below the {AVERAGE_DAYS}-day average,")
    print(f"        sell {THRESHOLD}% above it.")
    print("=" * 56)

    if trades:
        print("\n  Trades:")
        for date, kind, price, shares in trades:
            print(f"    {date.strftime('%d %b %Y')}  {kind:<4}  {shares:>4} shares at ${price:,.2f}")
    else:
        print("\n  The bot never traded - the price never moved far enough from the average.")

    print()
    print(f"  Number of trades:      {len(trades)}  "
          f"({sum(t[1] == 'BUY' for t in trades)} buys, {sum(t[1] == 'SELL' for t in trades)} sells)")
    print(f"  Starting cash:         ${STARTING_CASH:,.2f}")
    print(f"  Bot's final balance:   ${final_balance:,.2f}")
    print(f"  Bot's profit/loss:     {bot_pct:+.2f}%")
    if still_holding:
        print(f"  (still holding {still_holding} shares at the end - counted at the last price)")
    print()
    print(f"  Buy & hold balance:    ${hold_balance:,.2f}")
    print(f"  Buy & hold profit/loss:{hold_pct:+.2f}%")
    print()
    diff = bot_pct - hold_pct
    if diff > 0:
        print(f"  The bot BEAT buy-and-hold by {diff:.2f} percentage points.")
    else:
        print(f"  The bot did WORSE than buy-and-hold by {-diff:.2f} percentage points.")
    print("=" * 56)
    print("  Reminder: past results do not predict the future.")
    print()


def draw_chart(prices, trades):
    fig, ax = plt.subplots(figsize=(13, 6.5))
    ax.plot(prices.index, prices["Close"], label=f"{STOCK} price", color="#3b82f6", linewidth=1.4)
    ax.plot(prices.index, prices["Average"], label=f"{AVERAGE_DAYS}-day average", color="#f59e0b", linewidth=1.4)

    buys = [(d, p) for d, kind, p, _ in trades if kind == "BUY"]
    sells = [(d, p) for d, kind, p, _ in trades if kind == "SELL"]
    if buys:
        ax.scatter(*zip(*buys), color="#16a34a", s=70, zorder=5, label="Buy", edgecolors="white")
    if sells:
        ax.scatter(*zip(*sells), color="#dc2626", s=70, zorder=5, label="Sell", edgecolors="white")

    ax.set_title(f"{STOCK} - moving-average bot (pretend money)")
    ax.set_ylabel("Price ($)")
    ax.grid(alpha=0.3)
    ax.legend()
    fig.tight_layout()

    fig.savefig("chart.png", dpi=120)
    print("  Chart saved as chart.png in this folder.")
    plt.show()


if __name__ == "__main__":
    print(f"Downloading {YEARS} years of {STOCK} prices...")
    prices = get_prices()
    trades, final_balance, still_holding = backtest(prices)
    show_results(prices, trades, final_balance, still_holding)
    draw_chart(prices, trades)
