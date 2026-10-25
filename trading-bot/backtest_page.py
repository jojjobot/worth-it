# Dashboard page 1: the backtest - replays the past with pretend money.
# The trading rules live in bot.py, fees and tax in costs.py.

import pandas as pd
import plotly.graph_objects as go
import streamlit as st

import bot
import costs
from ui import BLUE, GREEN, GREY, ORANGE, RED, banner, card, colour_of, money


@st.cache_data(ttl=3600, show_spinner="Downloading prices...")
def load_prices(stock, average_days, years):
    return bot.get_prices(stock, average_days, years)


# ------------------------------ sidebar ------------------------------

with st.sidebar:
    st.header("Settings")
    stock = st.text_input("Stock symbol", value=bot.STOCK, help="e.g. AAPL, MSFT, TSLA, NVDA").strip().upper()
    strategy = st.radio("Method", ["safety net", "original"], index=["safety net", "original"].index(bot.STRATEGY),
                        format_func=lambda s: {"safety net": "Safety net (new)", "original": "Original"}[s],
                        help="Safety net: buy a dip, keep it while it rises, sell only if it falls a set % from its "
                             "high. Original: buy a dip, sell as soon as the price is above the average.")
    average_days = st.slider("Moving average days", 5, 100, bot.AVERAGE_DAYS)
    # each method keeps its own sliders (and defaults) so switching never mixes their numbers
    if strategy == "original":
        buy_dip = st.slider("Buy when below average by %", 0.5, 10.0, 2.0, step=0.5, key="dip_original")
        sell_above = st.slider("Sell when above average by %", 0.5, 10.0, bot.SELL_ABOVE, step=0.5)
        stop = bot.STOP
    else:
        buy_dip = st.slider("Buy when below average by %", 0.5, 10.0, bot.BUY_DIP, step=0.5, key="dip_safety")
        stop = st.slider("Sell if it falls from its high by %", 5.0, 30.0, bot.STOP, step=1.0,
                         help="The safety net: after buying, the bot remembers the highest price. "
                              "If the price falls this far below it, the bot sells.")
        sell_above = bot.SELL_ABOVE
    starting_cash = st.number_input("Starting cash ($)", min_value=100, max_value=10_000_000,
                                    value=bot.STARTING_CASH, step=1000)
    years = st.radio("Time period", [1, 2, 5], index=[1, 2, 5].index(bot.YEARS),
                     format_func=lambda y: f"{y} year{'s' if y > 1 else ''}", horizontal=True)
    st.caption("Pretend money only - no broker, no real trades. Past results do not predict the future.")

if not stock:
    st.info("Type a stock symbol in the sidebar.")
    st.stop()

try:
    prices = load_prices(stock, average_days, years)
except ValueError as e:
    st.error(str(e))
    st.stop()

# ------------------------------ the numbers ------------------------------

trades, balance = bot.backtest(prices, starting_cash, strategy, buy_dip, stop, sell_above, average_days)
hold = bot.buy_and_hold(prices, starting_cash)
trips = bot.round_trips(trades)
last_price = prices["Close"].iloc[-1]

# everything below is AFTER fees, German tax and the euro conversion - what you'd really keep
real = bot.after_costs(prices, trades, balance, starting_cash)
hold_real = bot.hold_after_costs(prices, starting_cash)
final = real["kept"]
profit = final - starting_cash
profit_pct = profit / starting_cash * 100
hold_profit = hold_real["kept"] - starting_cash
hold_pct = hold_profit / starting_cash * 100
won = profit_pct > hold_pct

rows = []
for trip in trips:
    buy, sell = trip["buy"], trip["sell"]
    sell_price = sell["price"] if sell else last_price
    sell_fee = sell["fee"] if sell else costs.trade_fee("SELL", buy["shares"], last_price)
    cost = buy["shares"] * buy["price"] + buy["fee"]
    pl = buy["shares"] * sell_price - sell_fee - cost
    rows.append({
        "Bought": buy["date"].strftime("%d %b %Y"),
        "Buy price": buy["price"],
        "Sold": sell["date"].strftime("%d %b %Y") if sell else "still open",
        "Sell price": sell_price,
        "Shares": buy["shares"],
        "Fees": buy["fee"] + sell_fee,
        "Profit/loss $": pl,
        "Profit/loss %": pl / cost * 100,
        "open": sell is None,
    })
table = pd.DataFrame(rows)
closed = table[~table["open"]] if len(table) else table
wins = int((closed["Profit/loss $"] > 0).sum()) if len(closed) else 0
win_rate = wins / len(closed) * 100 if len(closed) else 0

# ------------------------------ header ------------------------------

first_day = prices.index[0].strftime("%d %b %Y")
last_day = prices.index[-1].strftime("%d %b %Y")
st.title(f"📈 {stock} trading bot")
st.caption(f"Backtest {first_day} → {last_day} · "
           f"{bot.rule_text(strategy, buy_dip, stop, sell_above, average_days)}, stop-loss {bot.STOP_LOSS:g}% · "
           f"pretend money · results after fees, German tax and euro conversion")

if not trips:
    sentence = (f"The bot never traded - the price never fell {buy_dip:g}% below its average "
                f"(or one share cost more than the starting cash). "
                f"Simply holding the stock would have left you {hold_pct:+.1f}% after costs.")
elif won:
    sentence = (f"The bot made {len(trips)} trade{'s' if len(trips) != 1 else ''} and you'd keep {profit_pct:+.1f}% "
                f"after fees and tax, beating simply holding the stock, which would have left {hold_pct:+.1f}%.")
else:
    sentence = (f"The bot made {len(trips)} trade{'s' if len(trips) != 1 else ''} and you'd keep {profit_pct:+.1f}% "
                f"after fees and tax, but simply holding the stock would have left {hold_pct:+.1f}%.")
tone = GREEN if won else RED
banner(sentence, tone)

# ------------------------------ 1. summary cards ------------------------------

c1, c2, c3 = st.columns(3)
with c1:
    card("Starting cash", money(starting_cash), f"{stock}, {years} year{'s' if years > 1 else ''}")
with c2:
    card("You'd keep", money(final), f"before tax {money(real['before_tax'])}", colour_of(profit))
with c3:
    card("Costs paid", money(real["fees"] + real["tax"] + real["fx"]),
         f"fees {money(real['fees'])} · tax {money(real['tax'])} · euro conversion {money(real['fx'])}")

st.write("")
c4, c5, c6, c7 = st.columns(4)
with c4:
    card("Bot profit / loss", f"{profit_pct:+.2f}%", f"{money(profit, sign=True)} after costs", colour_of(profit))
with c7:
    card("Buy & hold", f"{hold_pct:+.2f}%", f"{money(hold_real['kept'])} after costs (tax {money(hold_real['tax'])})",
         colour_of(hold_profit))
with c5:
    card("Bot vs buy & hold", "WON ✓" if won else "LOST ✗",
         f"{profit_pct - hold_pct:+.2f} percentage points", tone)
with c6:
    open_note = " · 1 still open" if trips and trips[-1]["sell"] is None else ""
    card("Trades · win rate", f"{len(trips)} · {win_rate:.0f}%",
         f"{wins} of {len(closed)} closed trades made money{open_note}",
         GREEN if win_rate >= 50 else RED if len(closed) else "#f3f4f6")

st.write("")

# ------------------------------ 2. price chart ------------------------------


def why(t):
    action = "bought" if t["kind"] == "BUY" else "sold"
    return f"{t['reason']}<br>→ {action} {t['shares']} shares"


fig = go.Figure()
fig.add_trace(go.Scatter(x=prices.index, y=prices["Close"], name="Price", line=dict(color=BLUE, width=1.6),
                         hovertemplate="%{x|%d %b %Y}<br>Price $%{y:,.2f}<extra></extra>"))
fig.add_trace(go.Scatter(x=prices.index, y=prices["Average"], name=f"{average_days}-day average",
                         line=dict(color=ORANGE, width=1.6),
                         hovertemplate="%{x|%d %b %Y}<br>Average $%{y:,.2f}<extra></extra>"))
for kind, colour, symbol, label in [("BUY", GREEN, "triangle-up", "Buy"), ("SELL", RED, "triangle-down", "Sell")]:
    ts = [t for t in trades if t["kind"] == kind]
    if not ts:
        continue
    fig.add_trace(go.Scatter(
        x=[t["date"] for t in ts], y=[t["price"] for t in ts], mode="markers", name=label,
        marker=dict(color=colour, symbol=symbol, size=15, line=dict(color="#0e1117", width=1.5)),
        customdata=[why(t) for t in ts],
        hovertemplate=f"<b>{label.upper()}</b> %{{x|%d %b %Y}}<br>Price $%{{y:,.2f}}<br>%{{customdata}}<extra></extra>",
    ))
fig.update_layout(template="plotly_dark", height=520, margin=dict(l=10, r=10, t=40, b=10),
                  title="Price, average and trades", paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)",
                  legend=dict(orientation="h", y=1.02, x=1, xanchor="right", yanchor="bottom"),
                  hovermode="closest", yaxis_title="Price ($)")
fig.update_xaxes(gridcolor="#1f2533")
fig.update_yaxes(gridcolor="#1f2533", tickprefix="$")
st.plotly_chart(fig, width="stretch")

# ------------------------------ 3. balance chart ------------------------------

fig2 = go.Figure()
fig2.add_trace(go.Scatter(x=prices.index, y=balance, name="Bot", line=dict(color=GREEN if profit >= 0 else RED, width=2)))
fig2.add_trace(go.Scatter(x=prices.index, y=hold, name="Buy & hold", line=dict(color=GREY, width=2, dash="dot")))
fig2.add_hline(y=starting_cash, line=dict(color="#4b5563", width=1, dash="dash"),
               annotation_text="starting cash", annotation_font_color=GREY)
fig2.update_layout(template="plotly_dark", height=380, margin=dict(l=10, r=10, t=40, b=10),
                   title="Pretend account balance over time (fees included, before tax)", paper_bgcolor="rgba(0,0,0,0)",
                   plot_bgcolor="rgba(0,0,0,0)", hovermode="x unified",
                   legend=dict(orientation="h", y=1.02, x=1, xanchor="right", yanchor="bottom"))
fig2.update_traces(hovertemplate="$%{y:,.2f}")
fig2.update_xaxes(gridcolor="#1f2533")
fig2.update_yaxes(gridcolor="#1f2533", tickprefix="$")
st.plotly_chart(fig2, width="stretch")

# ------------------------------ 4. trade list ------------------------------

st.subheader("Every trade")
if table.empty:
    st.info("No trades in this period.")
else:
    def row_colour(row):
        c = GREEN if row["Profit/loss $"] > 0 else RED
        return [f"color: {c}; background-color: {c}14"] * len(row)

    shown = table.drop(columns="open")
    styled = shown.style.apply(row_colour, axis=1).format({
        "Buy price": "${:,.2f}", "Sell price": "${:,.2f}", "Fees": "${:,.2f}",
        "Profit/loss $": lambda x: money(x, sign=True), "Profit/loss %": "{:+.2f}%",
    })
    st.dataframe(styled, width="stretch", hide_index=True, height=35 * (len(shown) + 1) + 3)
    if table["open"].any():
        st.caption("The last trade is still open: its 'sell price' is the last day's price, so its profit is not locked in yet.")
    st.caption("Profit/loss per trade is after fees. German tax is worked out per year on all trades together "
               f"({costs.TAX_RATE * 100:.3f}% on profits above the {costs.TAX_FREE_EUR:,.0f} € allowance), "
               "so it is in the cards above, not in each row.")
