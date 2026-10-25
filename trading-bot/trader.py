# =====================================================================
#  THE TRADER - runs the safety-net method against a broker account.
#  Default: Alpaca PAPER trading = fake money, real market prices.
#  Start it with "Start Paper Trading.bat". Stop it with the red STOP
#  button on the dashboard (or by closing its window).
# =====================================================================

# ---------------- SETTINGS - change these freely ---------------------
MODE = "paper"          # "paper" = fake money (safe).  "live" = REAL MONEY - asks you to type a confirmation
BROKER = "alpaca"        # "alpaca" = your Alpaca account (keys in the .env file)
                        # "practice" = a pretend account on this computer, no sign-up needed (always fake money)
STOCKS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "SPY", "QQQ", "GLD", "KO"]

# the method (same as the dashboard's "Safety net")
AVERAGE_DAYS = 20       # moving average length in days
BUY_DIP = 1.0           # buy when the price is this % below the average
TRAILING_STOP = 15.0    # sell when the price falls this % from its highest point since buying

# safety limits
MAX_PER_TRADE_PCT = 10.0   # never put more than this % of the account into one buy
MAX_DAILY_LOSS_PCT = 3.0   # account down this % since yesterday's close -> no trading today
MAX_TOTAL_LOSS_PCT = 20.0  # account down this % since the bot started -> the bot shuts down for good
STOP_LOSS_PCT = 15.0       # every buy gets a stop-loss ORDER at the broker this % under the buy price,
                           # so it protects you even while this program is closed

# when to check: once a day, this many minutes before the US market closes (16:00 New York = 22:00 German time)
CHECK_MINUTES_BEFORE_CLOSE = 20
PRACTICE_CASH = 100000     # starting money of the "practice" account
# ---------------------------------------------------------------------

import csv
import json
import math
import os
import sys
import time
import warnings
from datetime import datetime, timedelta, timezone
from pathlib import Path

warnings.filterwarnings("ignore")

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
LOG_FILE = DATA / "trading_log.csv"
STATE_FILE = DATA / "state.json"
EQUITY_FILE = DATA / "equity.csv"
STOP_FILE = DATA / "STOP"          # written by the dashboard's STOP button
SHUTDOWN_FILE = DATA / "SHUTDOWN"  # written when the total-loss limit is hit
HEARTBEAT_FILE = DATA / "heartbeat"
LOG_FIELDS = ["time", "mode", "symbol", "action", "price", "shares", "reason", "result", "fees", "equity"]
CONFIRM_TEXT = "I UNDERSTAND THIS IS REAL MONEY"

import bot  # noqa: E402  (after warnings are silenced)
import costs  # noqa: E402


def account_key():
    """Records are kept apart per broker and mode, so paper results never mix with live ones."""
    return f"{BROKER}-{MODE if BROKER == 'alpaca' else 'paper'}"


# ------------------------------ files ------------------------------

def load_state():
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return {}


def save_state(state):
    DATA.mkdir(exist_ok=True)
    tmp = STATE_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2), encoding="utf-8")
    tmp.replace(STATE_FILE)


def log(symbol, action, reason, price=None, shares=None, result=None, fees=None, equity=None):
    DATA.mkdir(exist_ok=True)
    new = not LOG_FILE.exists()
    row = dict(time=datetime.now().strftime("%Y-%m-%d %H:%M:%S"), mode=account_key(), symbol=symbol, action=action,
               price=f"{price:.2f}" if price is not None else "", shares=shares if shares is not None else "",
               reason=reason, result=f"{result:.2f}" if result is not None else "",
               fees=f"{fees:.2f}" if fees is not None else "", equity=f"{equity:.2f}" if equity is not None else "")
    with LOG_FILE.open("a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=LOG_FIELDS)
        if new:
            w.writeheader()
        w.writerow(row)
    print(f"  {row['time']}  {symbol:<6} {action:<10} {reason}")


def read_log():
    if not LOG_FILE.exists():
        return []
    with LOG_FILE.open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


def record_equity(equity):
    DATA.mkdir(exist_ok=True)
    new = not EQUITY_FILE.exists()
    with EQUITY_FILE.open("a", newline="", encoding="utf-8") as f:
        if new:
            f.write("date,mode,equity\n")
        f.write(f"{datetime.now():%Y-%m-%d},{account_key()},{equity:.2f}\n")


# ------------------------------ brokers ------------------------------

class AlpacaBroker:
    def __init__(self, live):
        from dotenv import load_dotenv
        from alpaca.trading.client import TradingClient

        load_dotenv(HERE / ".env")
        prefix = "ALPACA_LIVE" if live else "ALPACA_PAPER"
        key, secret = os.getenv(f"{prefix}_KEY"), os.getenv(f"{prefix}_SECRET")
        if not key or not secret or "paste" in key.lower():
            raise RuntimeError(f"No {'LIVE' if live else 'PAPER'} keys in the .env file "
                               f"({prefix}_KEY / {prefix}_SECRET). See README.md, 'Getting your Alpaca keys'.")
        self.client = TradingClient(key, secret, paper=not live)

    def account(self):
        a = self.client.get_account()
        return dict(equity=float(a.equity), last_equity=float(a.last_equity), cash=float(a.cash))

    def positions(self):
        return {p.symbol: dict(qty=int(float(p.qty)), avg=float(p.avg_entry_price), price=float(p.current_price))
                for p in self.client.get_all_positions()}

    def market(self):
        c = self.client.get_clock()
        return dict(is_open=c.is_open, next_close=c.next_close, now=c.timestamp)

    def _filled_price(self, order_id, fallback):
        for _ in range(10):
            o = self.client.get_order_by_id(order_id)
            if o.filled_avg_price:
                return float(o.filled_avg_price)
            time.sleep(1)
        return fallback

    def buy(self, symbol, qty, price, stop_price):
        from alpaca.trading.enums import OrderClass, OrderSide, TimeInForce
        from alpaca.trading.requests import MarketOrderRequest, StopLossRequest

        o = self.client.submit_order(MarketOrderRequest(
            symbol=symbol, qty=qty, side=OrderSide.BUY, time_in_force=TimeInForce.GTC,
            order_class=OrderClass.OTO, stop_loss=StopLossRequest(stop_price=round(stop_price, 2))))
        return self._filled_price(o.id, price)

    def sell_all(self, symbol, price):
        self.cancel_orders(symbol)  # the stop-loss order holds the shares until it is cancelled
        time.sleep(1)
        o = self.client.close_position(symbol)
        return self._filled_price(o.id, price)

    def cancel_orders(self, symbol=None):
        from alpaca.trading.enums import QueryOrderStatus
        from alpaca.trading.requests import GetOrdersRequest

        if symbol is None:
            self.client.cancel_orders()
            return
        for o in self.client.get_orders(GetOrdersRequest(status=QueryOrderStatus.OPEN, symbols=[symbol], nested=True)):
            self.client.cancel_order_by_id(o.id)

    def stop_loss_fill(self, symbol, since):
        """Price at which a stop-loss order sold this stock since `since`, or None."""
        from alpaca.trading.enums import QueryOrderStatus
        from alpaca.trading.requests import GetOrdersRequest

        orders = self.client.get_orders(GetOrdersRequest(status=QueryOrderStatus.CLOSED, symbols=[symbol],
                                                         after=datetime.fromisoformat(since), nested=True))
        for o in orders:
            for leg in [o, *(o.legs or [])]:
                if str(leg.side).endswith("sell") and leg.filled_avg_price:
                    return float(leg.filled_avg_price)
        return None

    def sell_everything(self):
        self.client.close_all_positions(cancel_orders=True)


class PracticeBroker:
    """A pretend account kept in data/practice_account.json. Fills at the latest price;
    stop-loss orders are checked every time the bot looks."""
    FILE = DATA / "practice_account.json"

    def __init__(self):
        try:
            self.acct = json.loads(self.FILE.read_text(encoding="utf-8"))
        except (FileNotFoundError, ValueError):
            self.acct = dict(cash=float(PRACTICE_CASH), positions={}, last_equity=float(PRACTICE_CASH),
                             last_day=datetime.now().strftime("%Y-%m-%d"), fills=[])

    def _save(self):
        DATA.mkdir(exist_ok=True)
        self.FILE.write_text(json.dumps(self.acct, indent=2), encoding="utf-8")

    @staticmethod
    def _price(symbol):
        return float(bot.get_prices(symbol, 2, 0.1)["Close"].iloc[-1])

    def _check_stops(self):
        for sym, p in list(self.acct["positions"].items()):
            price = self._price(sym)
            if p.get("stop") and price <= p["stop"]:
                # a triggered stop becomes a market sell: it fills at the market price, which can be under the stop
                fee = costs.trade_fee("SELL", p["qty"], price)
                self.acct["cash"] += p["qty"] * price - fee
                self.acct["fills"].append(dict(symbol=sym, price=price, time=datetime.now().isoformat()))
                del self.acct["positions"][sym]
        self._save()

    def account(self):
        self._check_stops()
        equity = self.acct["cash"] + sum(p["qty"] * self._price(s) for s, p in self.acct["positions"].items())
        today = datetime.now().strftime("%Y-%m-%d")
        if self.acct["last_day"] != today:  # a new day: yesterday's value becomes "last_equity"
            self.acct["last_equity"], self.acct["last_day"] = self.acct.get("today_equity", equity), today
        self.acct["today_equity"] = equity
        self._save()
        return dict(equity=equity, last_equity=self.acct["last_equity"], cash=self.acct["cash"])

    def positions(self):
        return {s: dict(qty=p["qty"], avg=p["avg"], price=self._price(s)) for s, p in self.acct["positions"].items()}

    def market(self):
        now = datetime.now(timezone.utc)
        return dict(is_open=now.weekday() < 5, next_close=now + timedelta(minutes=CHECK_MINUTES_BEFORE_CLOSE - 1), now=now)

    def buy(self, symbol, qty, price, stop_price):
        self.acct["cash"] -= qty * price + costs.trade_fee("BUY", qty, price)
        self.acct["positions"][symbol] = dict(qty=qty, avg=price, stop=round(stop_price, 2))
        self._save()
        return price

    def sell_all(self, symbol, price):
        p = self.acct["positions"].pop(symbol)
        self.acct["cash"] += p["qty"] * price - costs.trade_fee("SELL", p["qty"], price)
        self._save()
        return price

    def cancel_orders(self, symbol=None):
        for s, p in self.acct["positions"].items():
            if symbol in (None, s):
                p["stop"] = None
        self._save()

    def stop_loss_fill(self, symbol, since):
        for f in reversed(self.acct["fills"]):
            if f["symbol"] == symbol and f["time"] >= since:
                return f["price"]
        return None

    def sell_everything(self):
        for s in list(self.acct["positions"]):
            self.sell_all(s, self._price(s))


def make_broker():
    if BROKER == "practice":
        return PracticeBroker()
    if BROKER == "alpaca":
        return AlpacaBroker(live=(MODE == "live"))
    raise RuntimeError(f"BROKER must be 'alpaca' or 'practice', not {BROKER!r}")


# ------------------------------ the daily check ------------------------------

def daily_check(broker):
    """Looks at every stock once and acts. Returns False if the bot must stop for good."""
    key = account_key()
    state = load_state()
    me = state.setdefault(key, {})
    held = me.setdefault("holding", {})  # symbol -> {bought, buy_price, qty, peak, cost}

    if SHUTDOWN_FILE.exists():
        log("-", "SHUTDOWN", "The total-loss limit was hit earlier - the bot stays off (see the dashboard)")
        return False
    if STOP_FILE.exists():
        log("-", "STOPPED", "The STOP button was pressed - no trading until it is released on the dashboard")
        return False

    acct = broker.account()
    equity = acct["equity"]
    if "start_equity" not in me:
        me.update(start_equity=equity, start_date=datetime.now().strftime("%Y-%m-%d"), stocks=STOCKS)
        log("-", "START", f"Bot started with ${equity:,.2f} in the account", equity=equity)
    record_equity(equity)

    total_loss = (1 - equity / me["start_equity"]) * 100
    if total_loss >= MAX_TOTAL_LOSS_PCT:
        broker.cancel_orders()
        SHUTDOWN_FILE.write_text(datetime.now().isoformat(), encoding="utf-8")
        log("-", "SHUTDOWN", f"Account is down {total_loss:.1f}% since the start - more than the "
                             f"{MAX_TOTAL_LOSS_PCT:g}% limit. All orders cancelled, the bot shuts down.", equity=equity)
        save_state(state)
        return False
    day_loss = (1 - equity / acct["last_equity"]) * 100 if acct["last_equity"] else 0
    if day_loss >= MAX_DAILY_LOSS_PCT:
        log("-", "PAUSED", f"Account is down {day_loss:.1f}% since yesterday - more than the "
                           f"{MAX_DAILY_LOSS_PCT:g}% daily limit. No trading today.", equity=equity)
        me["last_check"] = datetime.now().strftime("%Y-%m-%d")
        save_state(state)
        return True

    positions = broker.positions()
    for symbol in STOCKS:
        try:
            prices = bot.get_prices(symbol, AVERAGE_DAYS, 1)
        except ValueError as e:
            log(symbol, "ERROR", str(e))
            continue
        price, average = float(prices["Close"].iloc[-1]), float(prices["Average"].iloc[-1])
        gap = (price - average) / average * 100
        h = held.get(symbol)

        if h and symbol not in positions:  # the stop-loss order at the broker sold it
            fill = broker.stop_loss_fill(symbol, h["bought"]) or price
            fee = costs.trade_fee("SELL", h["qty"], fill)
            result = h["qty"] * fill - fee - h["cost"]
            log(symbol, "SELL", f"Sold by the {STOP_LOSS_PCT:g}% stop-loss order at the broker", fill, h["qty"],
                result, fee, equity)
            del held[symbol]
            continue

        if h:
            since = prices[prices.index >= h["bought"][:10]]["Close"]
            h["peak"] = max(h["peak"], float(since.max()) if len(since) else price)
            fall = (1 - price / h["peak"]) * 100
            if fall > TRAILING_STOP:
                fill = broker.sell_all(symbol, price)
                fee = costs.trade_fee("SELL", h["qty"], fill)
                result = h["qty"] * fill - fee - h["cost"]
                log(symbol, "SELL", f"Price fell {fall:.1f}% from its high of ${h['peak']:,.2f} since buying, "
                                    f"more than the {TRAILING_STOP:g}% safety net", fill, h["qty"], result, fee, equity)
                del held[symbol]
            else:
                log(symbol, "HOLD", f"{fall:.1f}% under its high of ${h['peak']:,.2f} - safety net is at "
                                    f"{TRAILING_STOP:g}%", price, h["qty"], equity=equity)
            continue

        if symbol in positions:
            log(symbol, "SKIP", "The account holds this stock but the bot did not buy it - left alone", price)
            continue

        if gap < -BUY_DIP:
            budget = min(equity * MAX_PER_TRADE_PCT / 100, broker.account()["cash"])
            qty = bot.affordable(budget, price)
            if qty == 0:
                log(symbol, "SKIP", f"Wanted to buy ({-gap:.1f}% below the average) but the "
                                    f"{MAX_PER_TRADE_PCT:g}% limit / cash left is less than one share", price)
                continue
            fill = broker.buy(symbol, qty, price, price * (1 - STOP_LOSS_PCT / 100))
            fee = costs.trade_fee("BUY", qty, fill)
            held[symbol] = dict(bought=datetime.now().isoformat(timespec="seconds"), buy_price=fill, qty=qty,
                                peak=fill, cost=qty * fill + fee)
            log(symbol, "BUY", f"Price was {-gap:.1f}% below the {AVERAGE_DAYS}-day average (${average:,.2f}), "
                               f"more than the {BUY_DIP:g}% limit. Stop-loss order placed at "
                               f"${fill * (1 - STOP_LOSS_PCT / 100):,.2f}", fill, qty, fees=fee, equity=equity)
        else:
            log(symbol, "WAIT", f"Price is {gap:+.1f}% from the {AVERAGE_DAYS}-day average - waiting for a dip "
                                f"of more than {BUY_DIP:g}%", price)

    me["last_check"] = datetime.now().strftime("%Y-%m-%d")
    save_state(state)
    return True


# ------------------------------ starting up ------------------------------

def confirm_live():
    print()
    print("!" * 64)
    print("  LIVE MODE - THIS BOT WILL TRADE WITH REAL MONEY.")
    print("  You can lose money. Real-money accounts are for adults (18+) only.")
    print(f"  To continue, type exactly:  {CONFIRM_TEXT}")
    print("!" * 64)
    if input("> ").strip() != CONFIRM_TEXT:
        print("Not confirmed - nothing was started.")
        sys.exit(1)
    log("-", "LIVE", "Live mode confirmed by typing the confirmation")


def main():
    now_flag = "--now" in sys.argv
    if MODE not in ("paper", "live"):
        sys.exit(f'MODE must be "paper" or "live", not {MODE!r}')
    if MODE == "live" and BROKER == "practice":
        sys.exit('The practice broker is always fake money - set BROKER = "alpaca" for live mode.')
    print(f"Trading bot - {'PRACTICE ACCOUNT' if BROKER == 'practice' else 'ALPACA ' + MODE.upper()} "
          f"- {len(STOCKS)} stocks: {', '.join(STOCKS)}")
    if MODE == "live":
        confirm_live()
    try:
        broker = make_broker()
        acct = broker.account()
    except Exception as e:
        sys.exit(f"Could not connect to the broker: {e}")
    print(f"Connected. Account value: ${acct['equity']:,.2f}  (cash ${acct['cash']:,.2f})")
    if STOP_FILE.exists():
        sys.exit("The STOP button is pressed on the dashboard - release it there first.")
    if SHUTDOWN_FILE.exists():
        sys.exit("The bot was shut down by the total-loss limit - see the dashboard.")

    if now_flag:
        print("Checking now (--now)...")
        daily_check(broker)
        return

    print(f"Waiting - it checks once a day, {CHECK_MINUTES_BEFORE_CLOSE} minutes before the US market closes.")
    print("Leave this window open. To stop: the red STOP button on the dashboard, or close this window.\n")
    last_error = None
    while True:
        HEARTBEAT_FILE.write_text(datetime.now().isoformat(), encoding="utf-8")
        if STOP_FILE.exists():
            print("STOP button pressed - the bot stops.")
            return
        try:
            m = broker.market()
            today = datetime.now().strftime("%Y-%m-%d")
            done = load_state().get(account_key(), {}).get("last_check") == today
            to_close = (m["next_close"] - m["now"]).total_seconds() / 60
            if m["is_open"] and to_close <= CHECK_MINUTES_BEFORE_CLOSE and not done:
                if not daily_check(broker):
                    return
            last_error = None
        except Exception as e:  # a network hiccup must not kill the bot - try again in a minute
            error = f"{type(e).__name__}: {e}"
            if error != last_error:  # log a repeating error once, not every minute
                log("-", "ERROR", error)
            last_error = error
        time.sleep(60)


if __name__ == "__main__":
    main()
