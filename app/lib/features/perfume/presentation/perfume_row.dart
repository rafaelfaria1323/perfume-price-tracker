import 'package:clock/clock.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/widgets.dart';
import '../../search/domain/search_repository.dart';
import '../domain/perfume.dart';
import 'offer_text.dart';

/// A perfume in a list, with what its lowest price is for.
class const PerfumeRow({
  super.key,
  required final PerfumeSummary perfume,

  /// Shown when there is no price.
  required final String noPrice,
  required final VoidCallback onTap,
  final Widget? note,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final lowest = perfume.lowest;
    final name = Column(
      crossAxisAlignment: .start,
      children: [
        if (perfume.brand case final brand?)
          Text(brand, style: text.bodyMedium),
        Text(perfume.name, style: text.titleSmall),
        Text(
          perfumeKind(
            strings,
            concentrationName(perfume.concentration),
            perfume.gender,
          ),
          style: text.bodySmall,
        ),
      ],
    );
    final price = lowest == null
        ? null
        : Text(
            strings.fromPrice(Formatters.price(lowest.cents, context.language)),
            style: text.titleSmall!.copyWith(fontWeight: FontWeight.w600),
          );
    // Beside the name while the text leaves room for both.
    final beside = MediaQuery.textScalerOf(context).scale(16) < 21;
    return InkWell(
      onTap: onTap,
      child: PageWidth(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
        child: Column(
          crossAxisAlignment: .stretch,
          children: [
            if (beside && price != null)
              Row(
                crossAxisAlignment: .end,
                children: [
                  Expanded(child: name),
                  const SizedBox(width: 16),
                  price,
                ],
              )
            else ...[
              name,
              ?price,
            ],
            const SizedBox(height: 2),
            if (lowest == null)
              Text(noPrice, style: text.bodySmall)
            else ...[
              Wrap(
                alignment: beside ? .end : .start,
                crossAxisAlignment: .center,
                spacing: 8,
                runSpacing: 4,
                children: [
                  if (lowest.type != .bottle)
                    TypeTag(typeName(strings, lowest.type)),
                  if (lowest.preOrder) TypeTag(strings.preOrder),
                  Text(
                    _what(strings, lowest),
                    style: text.bodySmall,
                    textAlign: beside ? .end : .start,
                  ),
                ],
              ),
              Text(
                checkedText(strings, lowest.checkedAt, clock.now()),
                style: text.bodySmall,
                textAlign: beside ? .end : .start,
              ),
            ],
            if (note case final note?) ...[const SizedBox(height: 4), note],
          ],
        ),
      ),
    );
  }

  static String _what(AppLocalizations strings, LowestOffer lowest) => [
    if (lowest.type == .bottle) typeName(strings, lowest.type),
    sizeName(strings, lowest.sizeMl),
    if (!lowest.deliveryKnown) strings.deliveryUnknown,
  ].join(', ');
}
