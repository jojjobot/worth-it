# Trading bot dashboard - opens in the browser.
# Start it with "Start Dashboard.bat". Two pages: the backtest and the paper-trading account.

import streamlit as st

from ui import CSS

st.set_page_config(page_title="Trading Bot", page_icon="📈", layout="wide")
st.markdown(CSS, unsafe_allow_html=True)

page = st.navigation([
    st.Page("backtest_page.py", title="Backtest", icon="📈", default=True),
    st.Page("paper_page.py", title="Paper trading", icon="🤖"),
])
page.run()
