# Ten orders

Made by `npm run report` from the same solver the app uses. Every packing is re-checked by a separate set of rules (inside the box, nothing overlapping, nothing on top of "nothing on top" items, everything supported).

- **Without cutting** is the cheapest way to ship the order in the boxes the shop already owns, packed just as well but left at full height. It is not a deliberately bad box.
- **Rates are examples**: ₹45 for the first 500 g and ₹35 for each 500 g after that, on the higher of real weight and size weight (L × W × H ÷ 5000). Put your own courier's rates in the app and the numbers change.
- Boxes: Small 22 × 15 × 12 cm, Medium 30 × 20 × 20 cm, Large 40 × 30 × 20 cm.

| Order | Without cutting | Cost | With Dabba | On the scale / by size | Cost | Saved |
|---|---|---|---|---|---|---|
| Two candle gift boxes | Medium, uncut | ₹185 | Medium, cut to 8 cm | 900 g / 960 g | ₹80 | ₹105 |
| Two gift boxes and a free sachet | Medium, uncut | ₹185 | Medium, cut to 8 cm | 940 g / 960 g | ₹80 | ₹105 |
| One gift box | Small, uncut | ₹80 | Small, uncut | 455 g / 792 g | ₹80 | nothing |
| Three gift boxes | Large, uncut | ₹360 | Large, cut to 8 cm | 1370 g / 1920 g | ₹150 | ₹210 |
| One clay mug | Medium, uncut | ₹185 | Medium, cut to 13.4 cm | 520 g / 1608 g | ₹150 | ₹35 |
| Two mugs | Medium, uncut | ₹185 | Medium, cut to 13.4 cm | 860 g / 1608 g | ₹150 | ₹35 |
| A mug and three soaps | Medium, uncut | ₹185 | Medium, cut to 13.4 cm | 850 g / 1608 g | ₹150 | ₹35 |
| Two jar candles | Medium, uncut | ₹185 | Medium, cut to 12.8 cm | 800 g / 1536 g | ₹150 | ₹35 |
| Two diaries | Medium, uncut | ₹185 | Medium, cut to 6.4 cm | 840 g / 768 g | ₹80 | ₹105 |
| Six soaps | Small, uncut | ₹80 | Small, uncut | 755 g / 792 g | ₹80 | nothing |
| **All ten** | | **₹1815** | | | **₹1150** | **₹665** |

Dabba saves nothing on 2 of these ten, and says so in the app instead of inventing a saving.

These are calculated, not measured with a tape and a scale.
