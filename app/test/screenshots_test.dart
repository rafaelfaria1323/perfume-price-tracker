@Tags(['screenshots'])
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume.dart';
import 'package:perfume_price_tracker/features/perfume/domain/price_history.dart';
import 'package:perfume_price_tracker/features/search/domain/search_repository.dart';

import 'support/app.dart';
import 'support/fixtures.dart';

/// Pictures to look at, not to compare: `make app-screenshots`.
void main() {
  const phone = Size(390, 844);
  final search = FakeSearch()
    ..results = [
      PerfumeSummary(
        id: 1,
        brand: 'Givenchy',
        name: "L'Interdit",
        concentration: 'eau de parfum',
        gender: 'w',
        lowest: LowestOffer(
          cents: 7499,
          type: .tester,
          sizeMl: 80,
          deliveryKnown: true,
          checkedAt: DateTime.now(),
        ),
      ),
      PerfumeSummary(
        id: 2,
        brand: 'Givenchy',
        name: "L'Interdit Rouge",
        concentration: 'eau de parfum',
        gender: 'w',
        lowest: LowestOffer(
          cents: 2295,
          type: .giftSet,
          sizeMl: null,
          deliveryKnown: false,
          checkedAt: DateTime(2026, 11, 3),
        ),
      ),
      const PerfumeSummary(
        id: 3,
        name: 'Givenchy Linterdit',
        concentration: 'eau de toilette',
      ),
    ];
  final saved = details(
    perfume: const Perfume(
      id: 1,
      brand: 'Givenchy',
      name: "L'Interdit",
      concentration: 'eau de parfum',
      gender: 'w',
      notes: PerfumeNotes(
        family: 'Floral',
        top: ['Pear', 'Bergamot'],
        heart: ['Tuberose', 'Orange blossom', 'Jasmine'],
        base: ['Patchouli', 'Vanilla', 'Vetiver'],
        page: 'https://www.scento.com/',
      ),
    ),
    offers: [
      offer(1, type: .tester, price: 7000, delivery: 499),
      offer(2, price: 8750),
      offer(3, price: 5495, size: 35, shop: 'pc'),
      offer(
        4,
        type: .giftSet,
        price: 8990,
        shop: 'pc',
        contents: 'EDP 80 ml + leite corporal 75 ml',
      ),
      offer(5, type: .refill, price: 2290, size: 100, delivery: null),
      offer(7, price: 9290, shop: 'liberty', preOrder: true),
      offer(6, price: 9900, size: 100, inStock: false),
    ],
    lowest: [
      lowest(.bottle, 80, 8250),
      lowest(.tester, 80, 6900),
      lowest(.giftSet, 80, 8990),
    ],
  );

  final follows = FakeFollows()
    ..follows = [
      follow(1, targetCents: 7500, lowestCents: 7499),
      follow(
        2,
        name: "L'Interdit Rouge",
        targetCents: 6000,
        sizeMl: 80,
        types: {.bottle, .tester},
        lowestCents: 6990,
      ),
      follow(3, brand: 'Dior', name: 'Sauvage'),
    ];
  final alerts = FakeAlerts()
    ..alerts = [
      alert(3),
      alert(2, type: .giftSet, sizeMl: null, deliveryKnown: false),
      alert(1, type: .bottle, read: true),
    ];
  // Four months, with a sale, and a tester that sold out for a while.
  final points = [
    for (var day = 0; day < 120; day++) ...[
      PricePoint(
        day: DateTime.utc(2026, 8, 28 + day),
        type: .bottle,
        cents: day < 40
            ? 9400
            : day < 62
            ? 8250
            : 8750,
      ),
      if (day > 20 && (day < 70 || day > 84))
        PricePoint(
          day: DateTime.utc(2026, 8, 28 + day),
          type: .tester,
          cents: day < 70 ? 7600 : 7000,
        ),
      if (day > 95)
        PricePoint(
          day: DateTime.utc(2026, 8, 28 + day),
          type: .giftSet,
          cents: 8990,
        ),
    ],
  ];

  Future<void> picture(String name) => expectLater(
    find.byType(MaterialApp),
    matchesGoldenFile('../build/screenshots/$name.png'),
  );

  testWidgets('sign-in', (tester) async {
    await tester.pumpApp(
      auth: FakeAuth(signedIn: false),
      size: phone,
      pixelRatio: 2,
    );
    await picture('login');
  });

  testWidgets('search', (tester) async {
    await tester.pumpApp(search: search, size: phone, pixelRatio: 2);
    await picture('search_empty');
    await tester.searchFor('interdit');
    await picture('search');
  });

  testWidgets('perfume', (tester) async {
    final perfumes = FakePerfumes()..saved = saved;
    await tester.pumpApp(
      perfumes: perfumes,
      at: '/perfume/1',
      size: const Size(390, 1700),
      pixelRatio: 2,
    );
    await picture('perfume_reading');
    perfumes.finish({'primor': .updated, 'pc': .paused});
    await tester.settle();
    await picture('perfume');
    await tester.tap(find.text('Recarga').first);
    await tester.tap(find.text('80\u00a0ml').last);
    await tester.settle();
    await picture('perfume_80ml');
  });

  testWidgets('following', (tester) async {
    final perfumes = FakePerfumes()
      ..saved = saved
      ..points = {80: points};
    await tester.pumpApp(
      perfumes: perfumes,
      follows: follows,
      alerts: alerts,
      size: phone,
      pixelRatio: 2,
    );
    await picture('home');
    await tester.tap(find.text('A seguir'));
    await tester.settle();
    await picture('following');
    await tester.tap(find.text("L'Interdit"));
    await tester.settle();
    await tester.tap(find.byTooltip('A seguir. Alterar'));
    await tester.settle();
    await picture('follow_sheet');
  });

  testWidgets('the history', (tester) async {
    final perfumes = FakePerfumes()
      ..saved = saved
      ..points = {80: points};
    await tester.pumpApp(
      perfumes: perfumes,
      follows: follows,
      at: '/perfume/1',
      size: const Size(390, 2100),
      pixelRatio: 2,
    );
    perfumes.finish();
    await tester.tap(find.text('80\u00a0ml').last);
    await tester.settle();
    await picture('perfume_history');
  });

  testWidgets('alerts', (tester) async {
    await tester.pumpApp(
      alerts: alerts,
      at: '/alerts',
      size: phone,
      pixelRatio: 2,
    );
    await tester.settle();
    await picture('alerts');
  });

  testWidgets('narrow, with text twice as large', (tester) async {
    final perfumes = FakePerfumes()
      ..saved = saved
      ..points = {80: points};
    await tester.pumpApp(
      perfumes: perfumes,
      follows: follows,
      alerts: alerts,
      at: '/perfume/1',
      size: const Size(320, 5200),
      textScale: 2,
    );
    perfumes.finish();
    await tester.tap(find.text('80\u00a0ml').last);
    await tester.settle();
    await picture('large_history');
  });

  testWidgets('perfume on a computer, in English', (tester) async {
    final perfumes = FakePerfumes()..saved = saved;
    await tester.pumpApp(
      perfumes: perfumes,
      at: '/perfume/1',
      size: const Size(1200, 900),
      language: 'en',
    );
    perfumes.finish();
    await tester.settle();
    await picture('perfume_wide_en');
  });
}
