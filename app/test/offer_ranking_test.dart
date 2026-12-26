import 'package:flutter_test/flutter_test.dart';
import 'package:perfume_price_tracker/features/follows/domain/follow.dart';
import 'package:perfume_price_tracker/features/perfume/domain/offer.dart';
import 'package:perfume_price_tracker/features/perfume/domain/offer_ranking.dart';

import 'support/fixtures.dart';

void main() {
  List<int> ids(List<Offer> offers) => [for (final offer in offers) offer.id];

  final tester = offer(1, type: .tester, price: 7000);
  final bottle = offer(2, price: 8750);
  final set = offer(3, type: .giftSet, price: 8990, size: null);

  test('cheapest first, whatever the type', () {
    expect(ids(rankOffers([set, bottle, tester])), [1, 2, 3]);
  });

  test('at the same price, what the shop still has to order comes after', () {
    final ordered = offer(1, price: 8750, preOrder: true);
    expect(ids(rankOffers([ordered, bottle])), [2, 1]);
  });

  test('out of stock last, however cheap', () {
    final gone = offer(6, price: 100, inStock: false);
    expect(ids(rankOffers([gone, bottle])), [2, 6]);
  });

  test('only the chosen types', () {
    expect(
      ids(rankOffers([set, bottle, tester], chosen: {.bottle, .giftSet})),
      [2, 3],
    );
  });

  test('a size keeps its offers and the sets that do not state one', () {
    final small = offer(7, size: 35, price: 100);
    expect(ids(rankOffers([small, set, bottle], sizeMl: 80)), [2, 3]);
  });

  test('the sizes on offer, smallest first', () {
    expect(sizesOf([set, bottle, offer(7, size: 35), tester]), [35, 80]);
  });

  test('the lowest seen of each type, cheapest first', () {
    final seen = [
      lowest(null, 80, 6900),
      lowest(.tester, 80, 6900),
      lowest(.bottle, 80, 8000),
      lowest(.bottle, 35, 5000),
      lowest(.giftSet, null, 7500),
    ];
    List<(OfferType, int)> of(List<LowestPrice> list) => [
      for (final price in list) (price.type!, price.cents),
    ];
    expect(of(lowestByType(seen)), [
      (OfferType.bottle, 5000),
      (OfferType.tester, 6900),
      (OfferType.giftSet, 7500),
    ]);
    expect(of(lowestByType(seen, sizeMl: 80, chosen: {.bottle, .giftSet})), [
      (OfferType.giftSet, 7500),
      (OfferType.bottle, 8000),
    ]);
  });

  test('an offer is read as the database writes it', () {
    final read = Offer.fromJson(const {
      'offer_id': 9,
      'shop_id': 'pc',
      'shop_name': 'Perfumes & Companhia',
      'url': 'https://www.perfumesecompanhia.pt/x',
      'size_ml': null,
      'offer_type': 'gift_set',
      'price_cents': 9900,
      'total_cents': null,
      'contents': 'EDT 100 ml + gel',
      'in_stock': true,
      'pre_order': true,
      'checked_at': '2026-12-25T18:34:46+00:00',
    });
    expect(read.type, OfferType.giftSet);
    expect(read.preOrder, isTrue);
    expect(read.priceCents, 9900);
    expect(read.checkedAt, DateTime.utc(2026, 12, 25, 18, 34, 46));
  });

  test('the shelf: one of each type, those only sold out last', () {
    final shelf = cheapestOfEach([
      offer(1, price: 9000),
      offer(2, price: 8000),
      offer(3, type: .tester, price: 1000, inStock: false),
      offer(4, type: .refill, price: 8500, size: 50),
    ], sizeMl: 80);
    expect(ids(shelf), [2, 3]);
  });

  test('the cheapest of what is followed, as the database picks it', () {
    final offers = [
      offer(1, type: .giftSet, price: 1000, size: null),
      offer(2, type: .tester, price: 2000, inStock: false),
      offer(3, type: .tester, price: 3000),
    ];
    expect(cheapestFor(offers, sizeMl: null, types: allTypes)?.id, 1);
    // A set that does not state its size is not one of 80 ml.
    expect(cheapestFor(offers, sizeMl: 80, types: allTypes)?.id, 3);
    expect(cheapestFor(offers, sizeMl: null, types: {.refill}), isNull);
  });
}
