import 'package:flutter_test/flutter_test.dart';
import 'package:perfume_price_tracker/features/perfume/domain/offer.dart';
import 'package:perfume_price_tracker/features/perfume/domain/price_history.dart';

import 'support/fixtures.dart';

void main() {
  test('one line per type, broken where a day has no price', () {
    final history = PriceHistory([
      point(1, 9000),
      point(2, 9000),
      point(5, 8500),
      point(4, 7000, .tester),
    ]);
    expect(history.types, [OfferType.bottle, OfferType.tester]);
    expect(history.first, DateTime.utc(2026, 12));
    expect(history.last, DateTime.utc(2026, 12, 5));
    expect([for (final part in history.parts(.bottle)) part.length], [2, 1]);
    expect(history.at(.bottle, DateTime.utc(2026, 12, 2)), 9000);
    expect(history.at(.bottle, DateTime.utc(2026, 12, 3)), isNull);
  });

  test('a hidden type is left out, with its days', () {
    final history = PriceHistory([
      point(1, 9000),
      point(2, 9000),
      point(9, 7000, .tester),
    ]).without({.tester});
    expect(history.types, [OfferType.bottle]);
    expect(history.last, DateTime.utc(2026, 12, 2));
  });

  test('one day is no history', () {
    expect(const PriceHistory([]).isEnough, isFalse);
    expect(
      PriceHistory([point(1, 9000), point(1, 7000, .tester)]).isEnough,
      isFalse,
    );
    expect(PriceHistory([point(1, 9000), point(2, 9000)]).isEnough, isTrue);
  });

  test('the scale: whole euros around the prices, few lines', () {
    List<int> ticks(List<int> prices) => PriceHistory([
      for (final (index, cents) in prices.indexed) point(index + 1, cents),
    ]).ticks;
    expect(ticks([7499, 9000]), [7000, 7500, 8000, 8500, 9000]);
    expect(ticks([9000, 9000]), [8900, 9000, 9100]);
    expect(ticks([50, 50]), [0, 100]);
    expect(ticks([2000, 31000]), [0, 10000, 20000, 30000, 40000]);
  });
}
