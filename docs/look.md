# The look

A perfume bottle and its label. The memorable part is one: the top of every
page is the colour of the liquid, with the perfume's name on a white paper
label with one thin line inside its edge, as on a box. Choosing a size changes
the size on the label. Everything else is quiet.

- **Colours** (`app/lib/core/theme.dart`): ink `#1C2A35`, juice `#DDCB62`, pale
  juice `#F4EFCB` (only behind what to look at first: the cheapest offer, when
  its delivery is known, and new alerts), glass `#EFF3F4` (the page), label
  `#FFFFFF`, warning `#8A2342`.
- **The price chart** is the only place with other colours, one per type:
  bottle `#1757AC`, tester `#D95A16`, gift set `#00A888`, refill `#A8347A`.
  They were checked together on the page's colour, also for colour-blind eyes;
  each type also has its own dashes, and its price is written under the chart.
- **Type:** Jost, one family, bundled: the geometric letters of perfume boxes.
- **Layout:** the label is centred, everything else is left-aligned, at most
  640 px wide. Offers are rows with a line between them, not cards.
- **A type that is not a normal bottle** wears its own small label (Tester,
  Conjunto, Recarga), wherever its price is shown.
- Sentence case, no icons without a name for screen readers, no motion but the
  size changing on the label. Must fit 320 px with text at 200 %.
