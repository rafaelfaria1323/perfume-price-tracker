import 'package:clock/clock.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/app_language.dart';
import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../../perfume/domain/offer.dart';
import '../../perfume/presentation/offer_text.dart';
import '../../perfume/presentation/perfume_row.dart';
import '../domain/follow.dart';

/// How far the price is from the target, and what the target is for when that
/// is not everything: "8,50 € acima do alvo de 60,00 €, 80 ml, Tester". Beside
/// the tag that says a target was reached: "75,00 €, 80 ml".
String targetText(
  AppLocalizations strings,
  AppLanguage language,
  Follow follow,
) {
  final FollowChoice(:targetCents, :sizeMl, :types) = follow.choice;
  String price(int cents) => Formatters.price(cents, language);
  return [
    switch ((targetCents, follow.lowest?.cents)) {
      (null, _) => strings.noTarget,
      (final target?, _) when follow.reached => price(target),
      (final target?, final cents?) => strings.aboveTarget(
        price(cents - target),
        price(target),
      ),
      (final target?, null) => strings.targetIs(price(target)),
    },
    if (sizeMl != null) strings.size('$sizeMl'),
    if (types.length < OfferType.values.length)
      for (final type in OfferType.values)
        if (types.contains(type)) typeName(strings, type),
  ].join(', ');
}

/// A followed perfume in a list.
class const FollowRow(
  final Follow follow, {
  super.key,
  required final VoidCallback onTap,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final small = Theme.of(context).textTheme.bodySmall!;
    final lowest = follow.lowest;
    return PerfumeRow(
      brand: follow.brand,
      name: follow.name,
      concentration: follow.concentration,
      gender: follow.gender,
      family: follow.family,
      type: lowest?.type ?? .bottle,
      cents: lowest?.cents,
      onTap: onTap,
      lines: [
        if (lowest == null)
          Text(strings.followNoPrice, style: small)
        else
          TaggedText(
            tags: offerTags(strings, lowest.type, preOrder: lowest.preOrder),
            text: sizeAndType(strings, lowest.type, lowest.sizeMl),
          ),
        TaggedText(
          tags: [if (follow.reached) NewsTag(strings.reached)],
          text: targetText(strings, context.language, follow),
          style: small.copyWith(color: AppColors.ink),
        ),
        if (lowest != null)
          Text(
            checkedText(strings, lowest.checkedAt, clock.now()),
            style: small,
          ),
      ],
    );
  }
}
