import 'package:material_ui/material_ui.dart';

import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/widgets.dart';
import '../domain/offer.dart';

String typeName(AppLocalizations strings, OfferType type) => switch (type) {
  .bottle => strings.bottle,
  .tester => strings.tester,
  .giftSet => strings.giftSet,
  .refill => strings.refill,
};

String sizeName(AppLocalizations strings, int? sizeMl) =>
    sizeMl == null ? strings.sizeUnknown : strings.size('$sizeMl');

/// "tester de 80 ml", inside a sentence.
String typeOfSize(AppLocalizations strings, Offer offer) {
  final type = typeName(strings, offer.type).toLowerCase();
  return [
    if (offer.sizeMl case final size?)
      strings.typeOfSize(type, strings.size('$size'))
    else ...[
      type,
      strings.sizeUnknown,
    ],
    if (offer.preOrder) strings.preOrder.toLowerCase(),
  ].join(', ');
}

/// "Frasco, 80 ml", or only "80 ml" beside the tag that names the type.
String sizeAndType(AppLocalizations strings, OfferType type, int? sizeMl) => [
  if (type == .bottle) typeName(strings, type),
  sizeName(strings, sizeMl),
].join(', ');

/// The tags a price is never shown without.
List<Widget> offerTags(
  AppLocalizations strings,
  OfferType type, {
  required bool preOrder,
}) => [
  if (type != .bottle) TypeTag(typeName(strings, type)),
  if (preOrder) TypeTag(strings.preOrder),
];

/// What a set holds, in the shop's words, or that the bottle has no cap.
String? contentsText(AppLocalizations strings, Offer offer) =>
    offer.contents == Offer.noCap ? strings.noCap : offer.contents;

String checkedText(AppLocalizations strings, DateTime checkedAt, DateTime now) {
  final age = now.difference(checkedAt);
  // A clock that is behind says nothing about the age: the date does.
  if (age.inMinutes < 0) return strings.checkedOn(Formatters.date(checkedAt));
  if (age.inMinutes < 1) return strings.checkedNow;
  if (age.inHours < 1) return strings.checkedMinutes(age.inMinutes);
  if (age.inDays < 1) return strings.checkedHours(age.inHours);
  return strings.checkedOn(Formatters.date(checkedAt));
}
