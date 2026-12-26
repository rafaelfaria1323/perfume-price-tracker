# The look: "O frasco"

White pages, ink, and the drawn bottle. The memorable part is one: the liquid
in each drawing, and the tile behind it, have the colour of the perfume's scent
family. There are no perfume photos and no logos.

- **The drawings** (`app/lib/core/bottle.dart`) say what is sold: a bottle, a
  tester without its cap, a wrapped set, a refill pouch. The type is always
  written too, and a type that is not a normal bottle wears a small outlined
  label wherever its price is shown.
- **The liquid:** floral `#EFA3B4`, fresh `#8CC3D9`, amber `#E0A458`, citrus
  `#C9D66B`; lilac `#B9A9DA` when the family is not known, so no family may use
  it. Grey is only for what is sold out, an empty bottle for a page with
  nothing. Scento's fourteen families and three of the shops' share the four colours
  (`features/perfume/domain/scent_family.dart`). The family is Scento's, else
  what most of the perfume's shops write (`scent_family()` in the database).
- **Other colours** (`app/lib/core/theme.dart`): ink `#1C2A35`, quiet ink
  `#4A5964`, grey surface `#E8EDF0`, warning and "Novo" `#8A2342`.
- **The price chart** has its own colours, one per type: bottle `#1757AC`,
  tester `#D95A16`, gift set `#00A888`, refill `#A8347A`. They were checked
  together on white, also for colour-blind eyes; each type also has its own
  dashes, and its price is written under the chart.
- **Type:** Jost, one family, bundled. Large words grow less than the rest when
  the text is enlarged.
- **Layout:** left-aligned, at most 640 px wide, with the three places of the
  app (Início, A seguir, Alertas) in a bar at the bottom. Offers are rows with
  a line between them, not cards.
- **The shelf** on a perfume's page has the cheapest of each type, and is also
  the filter: the whole column is the button, and several can be on. It turns
  into rows when a word or a price does not fit its column.
- **Chosen:** one of several (a size) is filled with ink; any of several (a
  type) has an ink outline and a tick. "Alvo atingido" is a filled tag, never
  only a colour.
- **Notes** are translated by our own list
  (`features/perfume/presentation/note_names.dart`); a note that is not there
  stays in English.
- Sentence case, no icons without a name for screen readers, no motion of our
  own. Must fit 320 px with text at 200 %.
