# The dashboard's shared look: colours, cards and money formatting.

import streamlit as st

GREEN = "#22c55e"
RED = "#ef4444"
BLUE = "#60a5fa"
ORANGE = "#f59e0b"
GREY = "#9ca3af"

CSS = """
<style>
.block-container { padding-top: 2rem; max-width: 1400px; }
.card { background: #161b26; border: 1px solid #262d3d; border-radius: 12px;
        padding: 18px 20px; height: 100%; }
.card .label { color: #9ca3af; font-size: 0.8rem; letter-spacing: 0.06em;
               text-transform: uppercase; margin-bottom: 6px; }
.card .value { font-size: 1.9rem; font-weight: 700; line-height: 1.2;
               font-variant-numeric: tabular-nums; }
.card .sub { color: #9ca3af; font-size: 0.9rem; margin-top: 4px; }
.verdict { border-radius: 12px; padding: 16px 20px; font-size: 1.15rem;
           margin: 4px 0 18px 0; }
.check { border-radius: 10px; padding: 12px 16px; margin: 6px 0; font-size: 1.05rem; }
/* the STOP button: the only primary button on the paper page */
div[data-testid="stButton"] button[kind="primary"] { background: #dc2626; border-color: #dc2626;
        color: white; font-size: 1.4rem; font-weight: 800; padding: 0.9rem 0; letter-spacing: 0.08em; }
div[data-testid="stButton"] button[kind="primary"]:hover { background: #b91c1c; border-color: #b91c1c; }
</style>
"""


def card(label, value, sub="", colour="#f3f4f6"):
    st.markdown(
        f'<div class="card"><div class="label">{label}</div>'
        f'<div class="value" style="color:{colour}">{value}</div>'
        f'<div class="sub">{sub}</div></div>',
        unsafe_allow_html=True,
    )


def banner(text, colour, css_class="verdict"):
    st.markdown(f'<div class="{css_class}" style="background:{colour}1f; border:1px solid {colour}66">{text}</div>',
                unsafe_allow_html=True)


def money(x, sign=False):
    return f"{'+' if sign and x >= 0 else '-' if x < 0 else ''}${abs(x):,.2f}"


def colour_of(x):
    return GREEN if x >= 0 else RED
