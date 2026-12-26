@Tags(['screenshots'])
library;

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume.dart';
import 'package:perfume_price_tracker/features/perfume/domain/price_history.dart';
import 'package:perfume_price_tracker/features/perfume/domain/scent_family.dart';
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
        family: .floral,
        lowest: LowestOffer(
          cents: 7499,
          type: .tester,
          sizeMl: 80,
          checkedAt: DateTime.now(),
        ),
      ),
      PerfumeSummary(
        id: 2,
        brand: 'Givenchy',
        name: "L'Interdit Rouge",
        concentration: 'eau de parfum',
        gender: 'w',
        family: .amber,
        lowest: LowestOffer(
          cents: 2295,
          type: .giftSet,
          sizeMl: null,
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
      family: .floral,
      notes: PerfumeNotes(
        top: ['Pear', 'Bergamot'],
        heart: ['Tuberose', 'Orange Blossom', 'Jasmine'],
        base: ['Patchouli', 'Vanilla', 'Vetiver'],
        page: 'https://www.scento.com/',
      ),
    ),
    offers: [
      offer(1, type: .tester, price: 7000),
      offer(2, price: 8750),
      offer(3, price: 5495, size: 35, shop: 'pc'),
      offer(
        4,
        type: .giftSet,
        price: 8990,
        shop: 'pc',
        contents: 'EDP 80 ml + leite corporal 75 ml',
      ),
      offer(5, type: .refill, price: 2290, size: 100),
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
      follow(1, targetCents: 7500, lowestCents: 7499, family: .floral),
      follow(
        2,
        name: "L'Interdit Rouge",
        targetCents: 6000,
        sizeMl: 80,
        types: {.bottle, .tester},
        lowestCents: 6990,
        family: .amber,
      ),
      follow(3, brand: 'Dior', name: 'Sauvage', family: .marine),
    ];
  final alerts = FakeAlerts()
    ..alerts = [
      alert(3, family: .floral),
      alert(2, type: .giftSet, sizeMl: null, family: .floral),
      alert(1, type: .bottle, read: true, family: .floral),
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
    await tester.settle();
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
    await tester.tap(find.widgetWithText(ChoiceChip, '80\u00a0ml'));
    await tester.settle();
    await tester.tap(find.text('Tester').first);
    await tester.settle();
    // The ripple of the tap.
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
    await tester.tap(tester.inNav('A seguir'));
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
    await tester.tap(find.widgetWithText(ChoiceChip, '80\u00a0ml'));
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
    await tester.tap(find.widgetWithText(ChoiceChip, '80\u00a0ml'));
    await tester.settle();
    await picture('large_history');
  });

  testWidgets('pages with nothing', (tester) async {
    await tester.pumpApp(at: '/following', size: phone, pixelRatio: 2);
    await picture('following_empty');
    await tester.pumpApp(at: '/alerts', size: phone, pixelRatio: 2);
    await picture('alerts_empty');
    await tester.pumpApp(size: phone, pixelRatio: 2);
    await tester.searchFor('zzz');
    await tester.settle();
    await picture('search_nothing');
    final perfumes = FakePerfumes();
    await tester.pumpApp(
      perfumes: perfumes,
      at: '/perfume/1',
      size: phone,
      pixelRatio: 2,
    );
    await picture('perfume_first_time');
    perfumes.finish();
    await tester.settle();
    await picture('perfume_nobody');
  });

  testWidgets('the other pages, narrow and large', (tester) async {
    Future<void> show(String at, {FakeAuth? auth, bool empty = false}) =>
        tester.pumpApp(
          auth: auth,
          search: search,
          follows: empty ? null : follows,
          alerts: empty ? null : alerts,
          at: at,
          size: const Size(320, 1900),
          textScale: 2,
        );
    await show('/', auth: FakeAuth(signedIn: false));
    await picture('large_login');
    await show('/', empty: true);
    await picture('large_home_empty');
    await show('/');
    await picture('large_home');
    await tester.searchFor('interdit');
    await tester.settle();
    await picture('large_search');
    await show('/following');
    await picture('large_following');
    await show('/alerts');
    await picture('large_alerts');
  });

  testWidgets('every colour in one list', (tester) async {
    const found = [
      ('Lancôme', 'La Vie Est Belle', ScentFamily.floral),
      ('Prada', 'Luna Rossa', ScentFamily.aromatic),
      ('Burberry', 'Hero', ScentFamily.woody),
      ('Versace', 'Eros Energy', ScentFamily.citrus),
      ('Lattafa', 'Mashrabya', null),
      ('Giorgio Armani', 'Sì', ScentFamily.chypre),
    ];
    final colours = FakeSearch()
      ..results = [
        for (final (index, (brand, name, family)) in found.indexed)
          PerfumeSummary(
            id: index + 1,
            brand: brand,
            name: name,
            concentration: 'eau de parfum',
            family: family,
          ),
      ];
    await tester.pumpApp(search: colours, size: phone, pixelRatio: 2);
    await tester.searchFor('eau de parfum');
    await tester.settle();
    await picture('search_colours');
  });

  testWidgets('narrow, with a long name', (tester) async {
    final perfumes = FakePerfumes()
      ..saved = details(
        perfume: const Perfume(
          id: 1,
          brand: 'Victorio & Lucchino',
          name: 'Aguas Masculinas Elixir Negro Azabache',
          concentration: 'eau de toilette',
          gender: 'm',
        ),
        offers: saved.offers,
      );
    await tester.pumpApp(
      perfumes: perfumes,
      at: '/perfume/1',
      size: const Size(320, 1700),
      pixelRatio: 2,
    );
    perfumes.finish();
    await tester.settle();
    await picture('narrow_perfume');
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
