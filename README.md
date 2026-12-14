# ETCHED

Show me the etch. Paste a Solana CA or a rune name and ETCHED reads Bitcoin:
**ETCHED ✓**, **NAME TAKEN** or **NOT ETCHED ✗**, with block, supply, premine and the proof of the link.

- `index.html`, `styles.css`, `app.js`: the site
- `api/check.js`: one check (Solana CA, rune name or rune id)
- `api/board.js`: today's register of rune coins
- `lib/`: readers for ordinals.com, Etchy, Jupiter, DexScreener and the verdict engine

Set the coin's CA and X link at the top of `app.js` (`CONFIG`).
