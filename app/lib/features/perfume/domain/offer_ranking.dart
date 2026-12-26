import 'offer.dart';

/// The offers to show, cheapest first; out of stock last. At the same
/// price, what the shop has comes before what it still has to order.
/// [sizeMl] also keeps the gift sets that do not state a size. No type
/// [chosen]: every type.
List<Offer> rankOffers(
  List<Offer> offers, {
  int? sizeMl,
  Set<OfferType> chosen = const {},
}) {
  int by(Offer a, Offer b) {
    if (a.inStock != b.inStock) return a.inStock ? -1 : 1;
    final price = a.priceCents.compareTo(b.priceCents);
    if (price != 0) return price;
    if (a.preOrder != b.preOrder) return a.preOrder ? 1 : -1;
    return a.id.compareTo(b.id);
  }

  return [
    for (final offer in offers)
      if (_ofSize(offer.sizeMl, sizeMl) && _isChosen(offer.type, chosen)) offer,
  ]..sort(by);
}

/// The first of each type in [rankOffers]: the cheapest types first, and those
/// that are only sold out last.
List<Offer> cheapestOfEach(List<Offer> offers, {int? sizeMl}) {
  final seen = <OfferType>{};
  return [
    for (final offer in rankOffers(offers, sizeMl: sizeMl))
      if (seen.add(offer.type)) offer,
  ];
}

/// The cheapest in stock of what is followed, as the database picks it: a
/// size is only itself, not the sets that do not state theirs.
Offer? cheapestFor(
  List<Offer> offers, {
  required int? sizeMl,
  required Set<OfferType> types,
}) {
  for (final offer in rankOffers(offers)) {
    if (offer.inStock &&
        types.contains(offer.type) &&
        (sizeMl == null || offer.sizeMl == sizeMl)) {
      return offer;
    }
  }
  return null;
}

/// The sizes on offer, smallest first.
List<int> sizesOf(List<Offer> offers) =>
    ({for (final offer in offers) ?offer.sizeMl}.toList())..sort();

/// The lowest price seen of each type, cheapest first: the first is the
/// lowest of all.
List<LowestPrice> lowestByType(
  List<LowestPrice> seen, {
  int? sizeMl,
  Set<OfferType> chosen = const {},
}) {
  final lowest = <OfferType, LowestPrice>{};
  for (final price in seen) {
    final type = price.type;
    if (type == null || !_isChosen(type, chosen)) continue;
    if (!_ofSize(price.sizeMl, sizeMl)) continue;
    if (lowest[type] case final known? when known.cents <= price.cents) {
      continue;
    }
    lowest[type] = price;
  }
  return lowest.values.toList()..sort((a, b) => a.cents.compareTo(b.cents));
}

bool _isChosen(OfferType type, Set<OfferType> chosen) =>
    chosen.isEmpty || chosen.contains(type);

bool _ofSize(int? size, int? wanted) =>
    wanted == null || size == null || size == wanted;
