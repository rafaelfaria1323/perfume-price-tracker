import 'offer.dart';

/// The offers to show, cheapest first by what is paid; out of stock last. At
/// the same amount, a known delivery cost comes before an unknown one, and
/// what the shop has before what it still has to order.
/// [sizeMl] also keeps the gift sets that do not state a size.
List<Offer> rankOffers(
  List<Offer> offers, {
  int? sizeMl,
  Set<OfferType> hidden = const {},
}) {
  int by(Offer a, Offer b) {
    if (a.inStock != b.inStock) return a.inStock ? -1 : 1;
    final amount = a.amountCents.compareTo(b.amountCents);
    if (amount != 0) return amount;
    if ((a.deliveryCents == null) != (b.deliveryCents == null)) {
      return a.deliveryCents == null ? 1 : -1;
    }
    if (a.preOrder != b.preOrder) return a.preOrder ? 1 : -1;
    return a.id.compareTo(b.id);
  }

  return [
    for (final offer in offers)
      if (_ofSize(offer.sizeMl, sizeMl) && !hidden.contains(offer.type)) offer,
  ]..sort(by);
}

/// The sizes on offer, smallest first.
List<int> sizesOf(List<Offer> offers) =>
    ({for (final offer in offers) ?offer.sizeMl}.toList())..sort();

/// The lowest price seen of each type, cheapest first: the first is the
/// lowest of all.
List<LowestPrice> lowestByType(
  List<LowestPrice> seen, {
  int? sizeMl,
  Set<OfferType> hidden = const {},
}) {
  final lowest = <OfferType, LowestPrice>{};
  for (final price in seen) {
    final type = price.type;
    if (type == null || hidden.contains(type)) continue;
    if (!_ofSize(price.sizeMl, sizeMl)) continue;
    if (lowest[type] case final known? when known.cents <= price.cents) {
      continue;
    }
    lowest[type] = price;
  }
  return lowest.values.toList()..sort((a, b) => a.cents.compareTo(b.cents));
}

bool _ofSize(int? size, int? wanted) =>
    wanted == null || size == null || size == wanted;
