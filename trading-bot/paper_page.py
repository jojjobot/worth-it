# Dashboard page 2: the paper (or live) trading account that trader.py runs.
# Shows the account, the STOP button, the go-live checklist and the log.

from datetime import datetime

import pandas as pd
import plotly.graph_objects as go
import streamlit as st

import bot
import costs
import trader
from ui import GREEN, GREY, RED, banner, card, colour_of, money

LIVE = trader.MODE == "live" and trader.BROKER == "alpaca"
KEY = trader.account_key()

st.title("🤖 Paper trading" if not LIVE else "🔴 LIVE trading")
if LIVE:
    banner("<b>LIVE MODE - REAL MONEY.</b> Every trade the bot makes uses real money.", RED)
else:
    where = "the practice account on this computer" if trader.BROKER == "practice" else "your Alpaca paper account"
    banner(f"<b>PAPER MODE - fake money.</b> The bot trades {where} with real market prices. "
           f"Nothing here can cost real money.", GREEN)


@st.cache_data(ttl=60, show_spinner="Asking the broker...")
def snapshot():
    """Account and positions, or the error that stopped us getting them."""
    try:
        b = trader.make_broker()
        return dict(account=b.account(), positions=b.positions(), error=None)
    except Exception as e:
        return dict(account=None, positions={}, error=str(e))


def heartbeat_age():
    try:
        return (datetime.now() - datetime.fromisoformat(trader.HEARTBEAT_FILE.read_text(encoding="utf-8"))).total_seconds()
    except (FileNotFoundError, ValueError):
        return None


state = trader.load_state().get(KEY, {})
snap = snapshot()

# ------------------------------ status + STOP ------------------------------

age = heartbeat_age()
stopped = trader.STOP_FILE.exists()
shut = trader.SHUTDOWN_FILE.exists()
if shut:
    status, colour = "SHUT DOWN - the total-loss limit was hit", RED
elif stopped:
    status, colour = "STOPPED with the STOP button", RED
elif age is not None and age < 180:
    status, colour = "RUNNING - it checks once a day, 20 minutes before the US market closes (about 21:40 German time)", GREEN
else:
    status, colour = "NOT RUNNING - double-click 'Start Paper Trading.bat' to start it", GREY
left, right = st.columns([3, 1])
with left:
    banner(f"<b>Bot status:</b> {status}", colour)
    if state.get("last_check"):
        st.caption(f"Last daily check: {state['last_check']}")
with right:
    if st.button("STOP", type="primary", width="stretch", help="Cancels all open orders and stops the bot"):
        st.session_state.confirm_stop = True
    sell_too = st.checkbox("Also sell everything", help="Without this, what the bot owns stays in the account - "
                                                         "but without its stop-loss orders.")

if st.session_state.get("confirm_stop"):
    trader.DATA.mkdir(exist_ok=True)
    trader.STOP_FILE.write_text(datetime.now().isoformat(), encoding="utf-8")
    try:
        b = trader.make_broker()
        b.cancel_orders()
        if sell_too:
            b.sell_everything()
        trader.log("-", "STOP", "STOP button pressed: all orders cancelled" + (", everything sold" if sell_too else ""))
        st.success("Stopped. All open orders are cancelled" + (" and everything was sold." if sell_too else ".")
                   + " The bot window closes itself within a minute.")
    except Exception as e:
        trader.log("-", "STOP", f"STOP button pressed - the bot is stopped, but the broker could not be reached: {e}")
        st.error(f"The bot is stopped, but the broker could not be reached to cancel orders: {e}. "
                 "Cancel them on alpaca.markets to be sure.")
    st.session_state.confirm_stop = False
    snapshot.clear()
    stopped = True

if stopped or shut:
    with st.expander("Let the bot trade again"):
        if shut:
            st.warning(f"The account fell more than {trader.MAX_TOTAL_LOSS_PCT:g}% since the start. Starting again "
                       "also starts the count from today (and the 3-month paper-trading clock).")
        ok = st.checkbox("I understand and want the bot to trade again")
        if st.button("Release", disabled=not ok):
            trader.STOP_FILE.unlink(missing_ok=True)
            if shut:
                trader.SHUTDOWN_FILE.unlink(missing_ok=True)
                s = trader.load_state()
                s.pop(KEY, None)
                trader.save_state(s)
            trader.log("-", "RELEASED", "Trading allowed again from the dashboard")
            st.rerun()

# ------------------------------ the account ------------------------------

st.subheader("The account")
if snap["error"]:
    st.error(f"Can't reach the account: {snap['error']}")
    st.info("**To connect Alpaca paper trading:** see README.md → 'Getting your Alpaca keys'. "
            "Or, to try everything without an account, set `BROKER = \"practice\"` at the top of trader.py.")
else:
    acct, positions = snap["account"], snap["positions"]
    start = state.get("start_equity")
    c1, c2, c3, c4 = st.columns(4)
    with c1:
        card("Account value", money(acct["equity"]), f"cash {money(acct['cash'])}")
    with c2:
        if start:
            change = acct["equity"] - start
            change = round(change, 0) or 0.0  # cents of fees should not show as a red "-0.00%"
            card("Since the bot started", f"{change / start * 100:+.2f}%",
                 f"{money(change, sign=True)} since {state['start_date']} (before tax)", colour_of(change))
        else:
            card("Since the bot started", "-", "the first daily check has not run yet")
    with c3:
        day = round(acct["equity"] - acct["last_equity"], 0) or 0.0
        card("Today", f"{day / acct['last_equity'] * 100:+.2f}%" if acct["last_equity"] else "-",
             f"daily loss limit {trader.MAX_DAILY_LOSS_PCT:g}%", colour_of(day))
    with c4:
        card("Safety limits", f"{trader.MAX_PER_TRADE_PCT:g}% / trade",
             f"stop-loss {trader.STOP_LOSS_PCT:g}% · total-loss limit {trader.MAX_TOTAL_LOSS_PCT:g}%")

    if positions:
        held = state.get("holding", {})
        rows = [{"Stock": s, "Shares": p["qty"], "Bought at": p["avg"], "Now": p["price"],
                 "Profit/loss $": p["qty"] * (p["price"] - p["avg"]),
                 "Profit/loss %": (p["price"] / p["avg"] - 1) * 100,
                 "Since": held.get(s, {}).get("bought", "")[:10] or "not bought by the bot"}
                for s, p in positions.items()]
        table = pd.DataFrame(rows)
        styled = table.style.apply(lambda r: [f"color: {colour_of(r['Profit/loss $'])}"] * len(r), axis=1).format(
            {"Bought at": "${:,.2f}", "Now": "${:,.2f}", "Profit/loss $": lambda x: money(x, sign=True),
             "Profit/loss %": "{:+.2f}%"})
        st.dataframe(styled, width="stretch", hide_index=True)
    else:
        st.caption("The bot owns nothing right now.")

# ------------------------------ go-live checklist ------------------------------

st.subheader("Before going live: checklist")
log_rows = [r for r in trader.read_log() if r["mode"] == KEY]

if not state.get("start_date") or snap["error"]:
    st.info("The checklist fills in once the bot has done its first daily check.")
else:
    started = pd.Timestamp(state["start_date"])
    ready_on = started + pd.DateOffset(months=3)
    days = (pd.Timestamp.now().normalize() - started).days
    three_months = pd.Timestamp.now() >= ready_on and not LIVE

    # the bot, after costs: sold trades' profits per year + what it holds now, as if sold today
    gains = {}
    for r in log_rows:
        if r["action"] == "SELL" and r["result"]:
            y = int(r["time"][:4])
            gains[y] = gains.get(y, 0) + float(r["result"])
    value = acct["equity"]
    for s, p in positions.items():
        fee = costs.trade_fee("SELL", p["qty"], p["price"])
        value -= fee
        gains[datetime.now().year] = gains.get(datetime.now().year, 0) + p["qty"] * (p["price"] - p["avg"]) - fee
    bot_kept, _, _ = costs.kept(value, state["start_equity"], gains)
    bot_pct = (bot_kept / state["start_equity"] - 1) * 100

    # simply holding: the same money split evenly over the same stocks on the start day, never sold
    stocks = state.get("stocks", trader.STOCKS)
    per = state["start_equity"] / len(stocks)
    hold_value, hold_gain = 0.0, 0.0
    for s in stocks:
        try:
            px = bot.get_prices(s, 2, max(days / 365 + 0.05, 0.1))["Close"]
        except ValueError:
            continue
        px = px[px.index.strftime("%Y-%m-%d") >= state["start_date"]] if days else px.iloc[-1:]
        first, last = float(px.iloc[0]), float(px.iloc[-1])
        n = bot.affordable(per, first)
        fees = costs.trade_fee("BUY", n, first) + costs.trade_fee("SELL", n, last)
        hold_value += per + n * (last - first) - fees
        hold_gain += n * (last - first) - fees
    hold_kept, _, _ = costs.kept(hold_value, state["start_equity"], {datetime.now().year: hold_gain})
    hold_pct = (hold_kept / state["start_equity"] - 1) * 100
    beat = bot_pct - hold_pct >= 0.01  # a tie (both 0% on day one) is not a win

    if three_months:
        banner(f"🟢 &nbsp; <b>Paper trading for at least 3 months</b> - running since {state['start_date']} ({days} days)",
               GREEN, "check")
    else:
        banner(f"🔴 &nbsp; <b>Paper trading for at least 3 months</b> - {days} days so far, "
               f"ready on {ready_on:%d %b %Y}", RED, "check")
    banner(f"{'🟢' if beat else '🔴'} &nbsp; <b>Beat simply holding the same stocks, after fees and taxes</b> - "
           f"bot {bot_pct:+.2f}% vs holding {hold_pct:+.2f}%", GREEN if beat else RED, "check")
    if three_months and beat:
        st.success("Both are green. Going live would be a reasonable next step - start small. "
                   "Live trading needs an Alpaca brokerage account owned by an adult (18+).")
    else:
        st.warning("Not recommended to go live yet: keep paper trading until both lines are green. "
                   "A short good run can be luck - 3 months is the minimum, longer is better.")
    st.caption("Holding = the same starting money split evenly over the same stocks on the start day. "
               "Both sides pay fees and German tax as if everything were sold today.")

    eq = pd.read_csv(trader.EQUITY_FILE) if trader.EQUITY_FILE.exists() else pd.DataFrame()
    if len(eq):
        eq = eq[eq["mode"] == KEY]
    if len(eq) > 1:
        fig = go.Figure(go.Scatter(x=pd.to_datetime(eq["date"]), y=eq["equity"], line=dict(color=GREEN, width=2)))
        fig.add_hline(y=state["start_equity"], line=dict(color="#4b5563", dash="dash"), annotation_text="start")
        fig.update_layout(template="plotly_dark", height=300, margin=dict(l=10, r=10, t=40, b=10),
                          title="Account value at each daily check", paper_bgcolor="rgba(0,0,0,0)",
                          plot_bgcolor="rgba(0,0,0,0)")
        fig.update_yaxes(tickprefix="$", gridcolor="#1f2533")
        fig.update_xaxes(gridcolor="#1f2533")
        st.plotly_chart(fig, width="stretch")

# ------------------------------ the log ------------------------------

st.subheader("Every decision and trade")
all_rows = trader.read_log()
if not all_rows:
    st.caption("Nothing yet - the log fills in from the first daily check.")
else:
    log = pd.DataFrame(all_rows[::-1])
    only_trades = st.checkbox("Only buys, sells and safety events", value=False)
    if only_trades:
        log = log[~log["action"].isin(["WAIT", "HOLD"])]
    shades = {"BUY": GREEN, "SELL": RED, "STOP": RED, "SHUTDOWN": RED, "PAUSED": "#f59e0b", "ERROR": "#f59e0b"}
    styled = log.style.apply(lambda r: [f"color: {shades.get(r['action'], '#d1d5db')}"] * len(r), axis=1)
    st.dataframe(styled, width="stretch", hide_index=True, height=min(35 * (len(log) + 1) + 3, 600))
    st.download_button("Download the log (CSV)", trader.LOG_FILE.read_bytes(), "trading_log.csv", "text/csv")
