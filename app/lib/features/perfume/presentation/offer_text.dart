import '../../../core/app_language.dart';
import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../domain/offer.dart';

String typeName(AppLocalizations strings, OfferType type) => switch (type) {
  .bottle => strings.bottle,
  .tester => strings.tester,
  .giftSet => strings.giftSet,
  .refill => strings.refill,
};

String sizeName(AppLocalizations strings, int? sizeMl) =>
    sizeMl == null ? strings.sizeUnknown : strings.size('$sizeMl');

/// What a set holds, in the shop's words, or that the bottle has no cap.
String? contentsText(AppLocalizations strings, Offer offer) =>
    offer.contents == Offer.noCap ? strings.noCap : offer.contents;

/// What the delivery adds: nothing is free unless the shop says so.
String deliveryText(
  AppLocalizations strings,
  AppLanguage language,
  Offer offer,
) => switch (offer.deliveryCents) {
  null => strings.deliveryUnknown,
  0 => strings.freeDelivery,
  final delivery => strings.withDelivery(
    Formatters.price(offer.priceCents, language),
    Formatters.price(delivery, language),
  ),
};

String checkedText(AppLocalizations strings, DateTime checkedAt, DateTime now) {
  final age = now.difference(checkedAt);
  // A clock that is behind says nothing about the age: the date does.
  if (age.inMinutes < 0) return strings.checkedOn(Formatters.date(checkedAt));
  if (age.inMinutes < 1) return strings.checkedNow;
  if (age.inHours < 1) return strings.checkedMinutes(age.inMinutes);
  if (age.inDays < 1) return strings.checkedHours(age.inHours);
  return strings.checkedOn(Formatters.date(checkedAt));
}
