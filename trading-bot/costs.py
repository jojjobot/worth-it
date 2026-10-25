# =====================================================================
#  REAL-LIFE COSTS: broker fees and German tax.
#  Used by the backtest, the paper/live trader and the dashboard, so every
#  result shows what you would really KEEP. Looked up on 2026-10-25 -
#  check again before going live, these change.
# =====================================================================

# ---- Alpaca fees (Brokerage Fee Schedule, revised 12 Oct 2026:
#      https://files.alpaca.markets/disclosures/library/BrokFeeSched.pdf)
COMMISSION = 0.0              # $ per trade: Alpaca charges no commission on US stocks/ETFs
SEC_FEE_RATE = 0.0000206      # SEC fee: this x the trade's value, on SELLS only
CAT_FEE_PER_SHARE = 0.000003  # FINRA CAT fee: $ per share, on buys AND sells
FX_FEE_RATE = 0.015           # changing euros into dollars (and back): 1.5% ...
FX_FEE_MAX = 40.0             # ... but at most $40 per transfer

# ---- German tax on profits (2026)
TAX_RATE = 0.26375            # 25% Abgeltungsteuer + 5.5% Solidaritaetszuschlag on it (no church tax)
TAX_FREE_EUR = 1000.0         # Sparerpauschbetrag: the first 1,000 EUR of profit per year is tax-free
EUR_USD_FALLBACK = 1.1204     # 1 EUR in USD on 23 Oct 2026 - only used if the live rate can't be fetched
# ---------------------------------------------------------------------
#  Simplifications (good enough to compare, not a tax return):
#  - profits are converted to euros at today's rate, not each trade's day's rate
#  - a year's losses are carried into the next years (Verlustvortrag), but stock
#    and ETF losses are not kept in separate pots as the tax office does
#  - anything still held at the end is taxed as if it were sold on the last day

import math
from functools import lru_cache


def trade_fee(side, shares, price):
    """Alpaca's fees for one order, rounded UP to the cent like Alpaca does."""
    fee = COMMISSION + CAT_FEE_PER_SHARE * shares
    if side == "SELL":
        fee += SEC_FEE_RATE * shares * price
    return math.ceil(fee * 100 - 1e-9) / 100


def fx_fee(amount):
    """Converting this many dollars to/from euros."""
    return min(abs(amount) * FX_FEE_RATE, FX_FEE_MAX)


@lru_cache(maxsize=1)
def eur_usd():
    """Today's euro-dollar rate (how many dollars one euro buys)."""
    try:
        import yfinance as yf
        rate = float(yf.Ticker("EURUSD=X").history(period="5d")["Close"].iloc[-1])
        if 0.5 < rate < 2.5:
            return rate
    except Exception:
        pass
    return EUR_USD_FALLBACK


def tax_on(gains_by_year, rate=None):
    """German tax in dollars on profits per calendar year {2025: 1234.5, ...}.
    Each year the first TAX_FREE_EUR are free; losses carry forward."""
    allowance = TAX_FREE_EUR * (rate or eur_usd())
    tax, carried_loss = 0.0, 0.0
    for year in sorted(gains_by_year):
        gain = gains_by_year[year] - carried_loss
        if gain < 0:
            carried_loss, gain = -gain, 0.0
        else:
            carried_loss = 0.0
        tax += max(0.0, gain - allowance) * TAX_RATE
    return tax


def kept(final_value, starting_cash, gains_by_year):
    """What you would really keep: final value less tax and the euro conversion
    in and out. Returns (kept, tax, fx)."""
    tax = tax_on(gains_by_year)
    fx = fx_fee(starting_cash) + fx_fee(final_value - tax)
    return final_value - tax - fx, tax, fx
