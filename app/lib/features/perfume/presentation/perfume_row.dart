import 'package:material_ui/material_ui.dart';

import '../../../core/bottle.dart';
import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/widgets.dart';
import '../domain/offer.dart';
import '../domain/scent_family.dart';
import 'scent_text.dart';

/// A perfume in a list: drawn in the colour of its scent, with a price and
/// what that price is for in [lines].
class const PerfumeRow({
  super.key,
  final String? brand,
  required final String name,
  required final String concentration,
  required final String gender,
  final ScentFamily? family,

  /// Of the price.
  final OfferType type = .bottle,
  final int? cents,
  required final List<Widget> lines,
  required final VoidCallback onTap,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final liquid = liquidOf(family);
    final tile = DecoratedBox(
      decoration: BoxDecoration(
        color: liquid.tile,
        borderRadius: const BorderRadius.all(Radius.circular(12)),
      ),
      child: SizedBox(
        width: 62,
        height: 76,
        child: Center(
          child: BottleDrawing(type: type, liquid: liquid, width: 44),
        ),
      ),
    );
    final house = brand == null ? null : Text(brand!, style: text.bodySmall);
    final title = Text(name, style: text.titleSmall);
    final price = cents == null
        ? null
        : Text(
            Formatters.price(cents!, context.language),
            style: text.titleMedium,
          );
    final about = [
      Text(
        perfumeKind(context.strings, concentration, gender, family),
        style: text.bodySmall,
      ),
      ...lines,
    ];
    final Widget content;
    if (largeText(context)) {
      content = Column(
        crossAxisAlignment: .stretch,
        children: [
          Row(
            children: [
              tile,
              const SizedBox(width: 14),
              Expanded(child: house ?? const SizedBox.shrink()),
            ],
          ),
          const SizedBox(height: 4),
          title,
          ?price,
          ...about,
        ],
      );
    } else {
      content = Row(
        crossAxisAlignment: .start,
        children: [
          tile,
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: .stretch,
              children: [
                ?house,
                Row(
                  crossAxisAlignment: .baseline,
                  textBaseline: TextBaseline.alphabetic,
                  children: [
                    Expanded(child: title),
                    if (price != null) ...[const SizedBox(width: 12), price],
                  ],
                ),
                ...about,
              ],
            ),
          ),
        ],
      );
    }
    return InkWell(
      onTap: onTap,
      child: PageWidth(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
        child: content,
      ),
    );
  }
}
