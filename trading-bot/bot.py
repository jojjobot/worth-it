# =====================================================================
#  SIMPLE TRADING BOT - PRETEND MONEY ONLY
#  No broker, no real money. It replays the last few years of prices
#  and shows what WOULD have happened (a "backtest").
#  The dashboard (dashboard.py) uses the same rules from this file.
# =====================================================================

# ---------------- SETTINGS - change these freely ---------------------
STOCK = "AAPL"          # the stock's ticker symbol, e.g. "MSFT", "TSLA", "NVDA"
STRATEGY = "safety net" # "safety net" (new, default) or "original"
AVERAGE_DAYS = 20       # how many days the moving average looks back
BUY_DIP = 1.0           # in percent: buy when the price is this far BELOW the average
STOP = 15.0             # safety net only: sell if the price falls this % from its highest point since buying
SELL_ABOVE = 2.0        # original only: sell when the price is this far ABOVE the average
STOP_LOSS = 15.0        # both methods: sell if the price falls this % below the BUY price
                        # (15 = the same as the safety net on the day it buys, so the tested
                        #  results stay valid; trader.py places it at the broker as a real order)
STARTING_CASH = 10000   # pretend dollars to start with
YEARS = 2               # how many years of history to test on
# ---------------------------------------------------------------------
#  The two methods:
#  - original:   buy a dip under the average, sell as soon as the price is above it.
#  - safety net: buy a dip under the average, then KEEP the stock while it rises and
#                only sell if it falls STOP% from the highest price since buying
#                (a "trailing stop"). Tested 2026-10-25 on 7 assets x 1/2/5 years.
# ---------------------------------------------------------------------

import sys
import warnings
from datetime import datetime, timedelta

import yfinance as yf

import costs

warnings.filterwarnings("ignore")  # hide technical warnings from the libraries


def get_prices(stock=STOCK, average_days=AVERAGE_DAYS, years=YEARS):
    """Daily closing prices plus the moving average. Raises ValueError if there are none."""
    # Fetch a little extra history before the test window, so the average
    # is already worked out on the very first day of the test.
    end = datetime.now()
    start = end - timedelta(days=round(365.25 * years))
    warmup = start - timedelta(days=average_days * 2 + 30)

    data = yf.Ticker(stock).history(start=warmup, end=end, auto_adjust=True)
    if data.empty:
        raise ValueError(f"Could not get any prices for '{stock}'. Check the ticker symbol and your internet connection.")

    prices = data[["Close"]].copy()
    prices["Average"] = prices["Close"].rolling(average_days).mean()
    prices = prices[prices.index >= start.strftime("%Y-%m-%d")].dropna()
    if len(prices) < 2:
        raise ValueError(f"Not enough price history for '{stock}' to run the test.")
    return prices


def affordable(cash, price):
    """Whole shares the cash pays for, fees included."""
    n = int(cash // price)
    while n > 0 and n * price + costs.trade_fee("BUY", n, price) > cash:
        n -= 1
    return n


def stop_loss_reason(price, buy_price, stop_loss):
    if stop_loss and price < buy_price * (1 - stop_loss / 100):
        return (f"Price fell {(1 - price / buy_price) * 100:.1f}% below the buy price of ${buy_price:,.2f}, "
                f"more than the {stop_loss:g}% stop-loss")
    return None


def backtest(prices, starting_cash=STARTING_CASH, strategy=STRATEGY, buy_dip=BUY_DIP,
             stop=STOP, sell_above=SELL_ABOVE, average_days=AVERAGE_DAYS, stop_loss=STOP_LOSS):
    """Replays the rules day by day, paying Alpaca's fees on every trade.
    Returns (trades, balance) - trades is a list of dicts (each with a plain-English
    'reason' and its 'fee'; sells also carry 'profit' after fees), balance is the
    account's value (cash + shares) on every day, before tax."""
    cash = starting_cash
    shares = 0
    peak = 0  # highest price since buying (safety net)
    cost = 0  # what the shares held cost, fees included
    buy_price = 0
    trades = []
    balance = []

    for date, row in prices.iterrows():
        price, average = row["Close"], row["Average"]
        gap = (price - average) / average * 100  # % above (+) or below (-) the average
        if shares:
            peak = max(peak, price)

        if shares == 0 and gap < -buy_dip:
            # BUY as many whole shares as the cash allows
            to_buy = affordable(cash, price)
            if to_buy > 0:
                fee = costs.trade_fee("BUY", to_buy, price)
                shares = to_buy
                cost = shares * price + fee
                cash -= cost
                peak = buy_price = price
                reason = (f"Price was {-gap:.1f}% below the {average_days}-day average (${average:,.2f}), "
                          f"more than the {buy_dip:g}% limit")
                trades.append(dict(date=date, kind="BUY", price=price, shares=shares, reason=reason, fee=fee))

        elif shares > 0:
            reason = stop_loss_reason(price, buy_price, stop_loss)
            if reason:
                pass
            elif strategy == "original" and gap > sell_above:
                reason = (f"Price was {gap:.1f}% above the {average_days}-day average (${average:,.2f}), "
                          f"more than the {sell_above:g}% limit")
            elif strategy != "original" and price < peak * (1 - stop / 100):
                reason = (f"Price fell {(1 - price / peak) * 100:.1f}% from its high of ${peak:,.2f} "
                          f"since buying, more than the {stop:g}% safety net")
            if reason:
                # SELL everything
                fee = costs.trade_fee("SELL", shares, price)
                cash += shares * price - fee
                trades.append(dict(date=date, kind="SELL", price=price, shares=shares, reason=reason, fee=fee,
                                   profit=shares * price - fee - cost))
                shares = 0

        balance.append(cash + shares * price)

    return trades, balance


def buy_and_hold(prices, starting_cash=STARTING_CASH):
    """Value on every day of simply buying on day one (fees paid) and never selling."""
    first = prices["Close"].iloc[0]
    shares = affordable(starting_cash, first)
    leftover = starting_cash - shares * first - costs.trade_fee("BUY", shares, first)
    return [leftover + shares * p for p in prices["Close"]]


def after_costs(prices, trades, balance, starting_cash=STARTING_CASH):
    """What the bot's run would really leave you: anything still held is sold on the
    last day (fees paid), then German tax and the euro conversion come off.
    Returns dict(before_tax, kept, tax, fx, fees)."""
    gains = {}
    fees = sum(t["fee"] for t in trades)
    for t in trades:
        if t["kind"] == "SELL":
            gains[t["date"].year] = gains.get(t["date"].year, 0) + t["profit"]
    final = balance[-1]
    if trades and trades[-1]["kind"] == "BUY":  # still holding at the end
        b = trades[-1]
        last = prices["Close"].iloc[-1]
        fee = costs.trade_fee("SELL", b["shares"], last)
        final -= fee
        fees += fee
        year = prices.index[-1].year
        gains[year] = gains.get(year, 0) + b["shares"] * last - fee - (b["shares"] * b["price"] + b["fee"])
    kept, tax, fx = costs.kept(final, starting_cash, gains)
    return dict(before_tax=final, kept=kept, tax=tax, fx=fx, fees=fees)


def hold_after_costs(prices, starting_cash=STARTING_CASH):
    """The same for buy-and-hold: bought on day one, sold on the last day."""
    first, last = prices["Close"].iloc[0], prices["Close"].iloc[-1]
    shares = affordable(starting_cash, first)
    buy_fee = costs.trade_fee("BUY", shares, first)
    sell_fee = costs.trade_fee("SELL", shares, last)
    final = buy_and_hold(prices, starting_cash)[-1] - sell_fee
    gain = shares * (last - first) - buy_fee - sell_fee
    kept, tax, fx = costs.kept(final, starting_cash, {prices.index[-1].year: gain})
    return dict(before_tax=final, kept=kept, tax=tax, fx=fx, fees=buy_fee + sell_fee)


def round_trips(trades):
    """Pairs each BUY with the SELL after it. The last one may still be open (sell = None)."""
    pairs = []
    for t in trades:
        if t["kind"] == "BUY":
            pairs.append({"buy": t, "sell": None})
        else:
            pairs[-1]["sell"] = t
    return pairs


def rule_text(strategy=STRATEGY, buy_dip=BUY_DIP, stop=STOP, sell_above=SELL_ABOVE, average_days=AVERAGE_DAYS):
    buy = f"buy {buy_dip:g}% below the {average_days}-day average"
    if strategy == "original":
        return f"{buy}, sell {sell_above:g}% above it"
    return f"{buy}, sell if it falls {stop:g}% from its high"


# ------------------- running it the old way (Run Trading Bot.bat) -------------------

def show_results(prices, trades, balance):
    hold_balance = buy_and_hold(prices)[-1]
    final_balance = balance[-1]
    still_holding = trades[-1]["shares"] if trades and trades[-1]["kind"] == "BUY" else 0
    bot_pct = (final_balance / STARTING_CASH - 1) * 100
    hold_pct = (hold_balance / STARTING_CASH - 1) * 100
    first_day = prices.index[0].strftime("%d %b %Y")
    last_day = prices.index[-1].strftime("%d %b %Y")

    print()
    print("=" * 56)
    print(f"  BACKTEST: {STOCK}   {first_day} -> {last_day}")
    print(f"  Rule: {rule_text()}")
    print("=" * 56)

    if trades:
        print("\n  Trades:")
        for t in trades:
            print(f"    {t['date'].strftime('%d %b %Y')}  {t['kind']:<4}  {t['shares']:>4} shares at ${t['price']:,.2f}")
    else:
        print("\n  The bot never traded - the price never moved far enough from the average.")

    print()
    print(f"  Number of trades:      {len(trades)}  "
          f"({sum(t['kind'] == 'BUY' for t in trades)} buys, {sum(t['kind'] == 'SELL' for t in trades)} sells)")
    print(f"  Starting cash:         ${STARTING_CASH:,.2f}")
    print(f"  Bot's final balance:   ${final_balance:,.2f}")
    print(f"  Bot's profit/loss:     {bot_pct:+.2f}%")
    if still_holding:
        print(f"  (still holding {still_holding} shares at the end - counted at the last price)")
    print()
    print(f"  Buy & hold balance:    ${hold_balance:,.2f}")
    print(f"  Buy & hold profit/loss:{hold_pct:+.2f}%")
    print()
    bot_real = after_costs(prices, trades, balance)
    hold_real = hold_after_costs(prices)
    print("  AFTER FEES, GERMAN TAX AND EURO CONVERSION (what you'd really keep):")
    print(f"    Bot:         ${bot_real['kept']:,.2f}  ({(bot_real['kept'] / STARTING_CASH - 1) * 100:+.2f}%)"
          f"  - fees ${bot_real['fees']:,.2f}, tax ${bot_real['tax']:,.2f}, conversion ${bot_real['fx']:,.2f}")
    print(f"    Buy & hold:  ${hold_real['kept']:,.2f}  ({(hold_real['kept'] / STARTING_CASH - 1) * 100:+.2f}%)"
          f"  - fees ${hold_real['fees']:,.2f}, tax ${hold_real['tax']:,.2f}, conversion ${hold_real['fx']:,.2f}")
    print()
    bot_pct = (bot_real["kept"] / STARTING_CASH - 1) * 100
    hold_pct = (hold_real["kept"] / STARTING_CASH - 1) * 100
    diff = bot_pct - hold_pct
    if diff > 0:
        print(f"  The bot BEAT buy-and-hold by {diff:.2f} percentage points.")
    else:
        print(f"  The bot did WORSE than buy-and-hold by {-diff:.2f} percentage points.")
    print("=" * 56)
    print("  Reminder: past results do not predict the future.")
    print()


def draw_chart(prices, trades):
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(13, 6.5))
    ax.plot(prices.index, prices["Close"], label=f"{STOCK} price", color="#3b82f6", linewidth=1.4)
    ax.plot(prices.index, prices["Average"], label=f"{AVERAGE_DAYS}-day average", color="#f59e0b", linewidth=1.4)

    buys = [(t["date"], t["price"]) for t in trades if t["kind"] == "BUY"]
    sells = [(t["date"], t["price"]) for t in trades if t["kind"] == "SELL"]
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
    try:
        prices = get_prices()
    except ValueError as e:
        sys.exit(str(e))
    trades, balance = backtest(prices)
    show_results(prices, trades, balance)
    draw_chart(prices, trades)
