@Tags(['screenshots'])
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume.dart';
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
      offer(6, price: 9900, size: 100, inStock: false),
    ],
    lowest: [
      lowest(.bottle, 80, 8250),
      lowest(.tester, 80, 6900),
      lowest(.giftSet, 80, 8990),
    ],
  );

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
