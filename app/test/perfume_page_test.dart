import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:perfume_price_tracker/core/strings.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume_repository.dart';
import 'package:perfume_price_tracker/features/perfume/presentation/offer_text.dart';
import 'package:perfume_price_tracker/features/perfume/presentation/type_shelf.dart';

import 'support/app.dart';
import 'support/fixtures.dart';

final _offers = [
  offer(1, type: .tester, price: 7000),
  offer(2, price: 8750, age: const Duration(hours: 5)),
  offer(3, price: 2000, size: 35, shop: 'pc'),
  offer(
    4,
    type: .giftSet,
    price: 8990,
    size: null,
    shop: 'pc',
    contents: 'EDP 50 ml + leite corporal 75 ml',
  ),
  offer(5, type: .refill, price: 6000, size: 100, inStock: false),
];

/// On the shelf at the top of the page.
Finder onShelf(String text) =>
    find.descendant(of: find.byType(TypeShelf), matching: find.text(text));

void main() {
  Future<FakePerfumes> open(
    WidgetTester tester, {
    PerfumeDetails? saved,
    double textScale = 1,
    // Tall: a list only builds what is on screen.
    Size size = const Size(320, 3000),
  }) async {
    final perfumes = FakePerfumes()..saved = saved ?? details(offers: _offers);
    await tester.pumpApp(
      perfumes: perfumes,
      at: '/perfume/1',
      textScale: textScale,
      size: size,
    );
    return perfumes;
  }

  testWidgets('each offer says its type, cost, stock and check time', (
    tester,
  ) async {
    await open(tester);
    // On the shelf, and on its offer.
    expect(find.text('70,00\u00a0€'), findsNWidgets(2));
    expect(find.text('87,50\u00a0€'), findsOneWidget);
    expect(find.textContaining('não incluem portes de envio'), findsOneWidget);
    // Its oldest price.
    expect(
      onShelf('Portes não incluídos. Verificado há 3 min'),
      findsOneWidget,
    );
    expect(find.text('Verificado há 3 min'), findsNWidgets(3));
    expect(find.text('Verificado há 5 h'), findsOneWidget);
    expect(find.text('Esgotado. Verificado há 3 min'), findsOneWidget);
    expect(onShelf('Esgotado'), findsOneWidget);
    expect(
      find.text('tamanho não indicado, EDP 50 ml + leite corporal 75 ml'),
      findsOneWidget,
    );
    for (final type in ['Tester', 'Conjunto', 'Recarga']) {
      expect(find.text(type), findsNWidgets(2), reason: type);
    }
    expect(find.text('Frasco, 80\u00a0ml'), findsOneWidget);
    // Cheapest first; what is sold out goes last.
    final tops = [
      for (final type in ['Frasco', 'Tester', 'Conjunto', 'Recarga'])
        tester.getTopLeft(onShelf(type)),
    ];
    for (final (index, at) in tops.indexed.skip(1)) {
      expect(
        at.dx + at.dy,
        greaterThan(tops[index - 1].dx + tops[index - 1].dy),
      );
    }
  });

  testWidgets('a shop that leaves islands out says so', (tester) async {
    await open(
      tester,
      saved: details(
        offers: [
          offer(1, shop: 'parfumgroup'),
          offer(2),
        ],
      ),
      textScale: 2,
    );
    expect(find.text('Não entrega nas ilhas'), findsOneWidget);
  });

  testWidgets('a size and the types choose the offers', (tester) async {
    await open(tester);
    expect(onShelf('20,00\u00a0€'), findsOneWidget);
    await tester.tap(find.widgetWithText(ChoiceChip, '80\u00a0ml'));
    await tester.settle();
    expect(find.text('20,00\u00a0€'), findsNothing);
    expect(onShelf('87,50\u00a0€'), findsOneWidget);
    // Only a price of another size says it there.
    expect(onShelf('80\u00a0ml'), findsNothing);
    expect(onShelf('tamanho não indicado'), findsOneWidget);

    final bottle = find.text('Frasco, 80\u00a0ml');
    expect(bottle, findsOneWidget);
    await tester.tap(onShelf('Tester'));
    await tester.settle();
    expect(bottle, findsNothing);
    await tester.tap(onShelf('Frasco'));
    await tester.settle();
    expect(bottle, findsOneWidget);
    expect(find.textContaining('leite corporal'), findsNothing);
    await tester.tap(onShelf('Frasco'));
    await tester.tap(onShelf('Tester'));
    await tester.settle();
    expect(find.textContaining('leite corporal'), findsOneWidget);
  });

  testWidgets('the shelf: columns, or rows when they do not fit', (
    tester,
  ) async {
    final handle = tester.ensureSemantics();
    double lean() =>
        tester.getTopLeft(onShelf('Tester')).dy -
        tester.getTopLeft(onShelf('Frasco')).dy;
    await open(tester, size: const Size(390, 3000));
    expect(lean(), 0);
    expect(
      tester.getSemantics(onShelf('Tester')),
      isSemantics(isButton: true, isSelected: false),
    );
    await tester.tap(onShelf('Tester'));
    await tester.settle();
    expect(
      tester.getSemantics(onShelf('Tester')),
      isSemantics(isButton: true, isSelected: true),
    );
    await open(tester, size: const Size(390, 5000), textScale: 1.6);
    expect(lean(), greaterThan(40));
    handle.dispose();
  });

  testWidgets('a price is not shown without its size', (tester) async {
    await open(
      tester,
      saved: details(
        offers: [
          offer(1, size: 100),
          offer(2, type: .giftSet, size: null),
        ],
        lowest: [lowest(.bottle, 100, 8000)],
      ),
    );
    expect(onShelf('100\u00a0ml'), findsOneWidget);
    expect(onShelf('tamanho não indicado'), findsOneWidget);
    expect(find.text('Frasco, 100\u00a0ml'), findsNWidgets(2));
  });

  testWidgets('a chosen type that is gone does not hide the others', (
    tester,
  ) async {
    final perfumes = await open(
      tester,
      saved: details(
        offers: [
          offer(1),
          offer(2, type: .tester),
        ],
      ),
    );
    await tester.tap(onShelf('Tester'));
    await tester.settle();
    perfumes
      ..saved = details(offers: [offer(1, price: 4000)])
      ..finish();
    await tester.settle();
    expect(find.text('40,00\u00a0€'), findsNWidgets(2));
  });

  testWidgets('many offers: the first ones, and all when asked', (
    tester,
  ) async {
    await open(
      tester,
      saved: details(
        offers: [
          for (var id = 1; id <= 15; id++) offer(id, price: 5000 + id * 100),
        ],
      ),
    );
    expect(find.text('Primor'), findsNWidgets(6));
    await tester.tap(find.text('Ver as 15 ofertas'));
    await tester.settle();
    expect(find.text('Primor'), findsNWidgets(15));
    expect(find.text('Ver as 15 ofertas'), findsNothing);
  });

  testWidgets('the price against the lowest one seen', (tester) async {
    final perfumes = FakePerfumes()
      ..saved = details(
        offers: [offer(1, type: .tester, price: 7000)],
        lowest: [lowest(.tester, 80, 6900)],
      );
    Future<void> show() => tester.pumpApp(
      perfumes: perfumes,
      at: '/perfume/1',
      size: const Size(320, 3000),
    );
    const above = 'Tester: 1,00\u00a0€ acima do preço mais baixo visto.';
    await show();
    // Not before there is a history to speak of.
    expect(find.text(above), findsNothing);
    perfumes.points = {
      80: [point(1, 6900, .tester), point(2, 7000, .tester)],
    };
    await show();
    expect(find.text(above), findsOneWidget);
  });

  testWidgets('a shop that could not be refreshed is named', (tester) async {
    final perfumes = await open(tester);
    expect(find.textContaining('A ler os preços'), findsOneWidget);
    perfumes.finish({'primor': .paused, 'pc': .updated});
    await tester.settle();
    expect(find.textContaining('A ler os preços'), findsNothing);
    expect(
      find.textContaining('Não foi possível atualizar a Primor'),
      findsOneWidget,
    );
    expect(
      find.textContaining('atualizar a Perfumes & Companhia'),
      findsNothing,
    );
    expect(find.text('70,00\u00a0€'), findsNWidgets(2));
    expect(find.text('Verificado há 3 min'), findsNWidgets(3));
  });

  testWidgets('first time: says it is reading, then that there is nothing', (
    tester,
  ) async {
    final perfumes = await open(tester, saved: details());
    expect(find.textContaining('A ler os preços'), findsOneWidget);
    expect(find.textContaining('Nenhuma loja'), findsNothing);
    perfumes.finish();
    await tester.settle();
    expect(find.textContaining('Nenhuma loja'), findsOneWidget);
    expect(find.text('Notas'), findsNothing);
    expect(find.text('Preço mais baixo visto'), findsNothing);
  });

  testWidgets('a scent family without any notes', (tester) async {
    await open(
      tester,
      saved: details(
        perfume: const Perfume(
          id: 1,
          name: 'Fame',
          concentration: 'eau de parfum',
          family: .woody,
        ),
        offers: _offers,
      ),
    );
    expect(find.text('Eau de Parfum, amadeirado'), findsOneWidget);
    expect(find.text('Ver no Scento'), findsNothing);
  });

  testWidgets('notes with their source, and the lowest prices', (tester) async {
    await open(
      tester,
      saved: details(
        perfume: const Perfume(
          id: 1,
          name: "L'Interdit",
          concentration: 'eau de parfum',
          family: .floral,
          notes: PerfumeNotes(
            top: ['Pear', 'Bergamot'],
            base: ['Patchouli'],
            page: 'https://www.scento.com/perfume/x',
          ),
        ),
        offers: _offers,
        lowest: [lowest(.bottle, 80, 8000), lowest(.tester, 80, 6900)],
      ),
    );
    expect(find.text('Pera, bergamota'), findsOneWidget);
    expect(find.text('Coração'), findsNothing);
    expect(find.text('Ver no Scento'), findsOneWidget);
    expect(find.text('Tester, 80\u00a0ml'), findsOneWidget);
    expect(find.text('69,00\u00a0€ a 20/12/2026'), findsOneWidget);
  });

  testWidgets('a tester without its cap says so', (tester) async {
    await open(
      tester,
      saved: details(
        offers: [
          offer(1, type: .tester, shop: 'cheprofumo', contents: 'no cap'),
        ],
      ),
    );
    expect(find.text('Che Profumo'), findsOneWidget);
    expect(find.text('80\u00a0ml, sem tampa'), findsOneWidget);
    expect(find.text('no cap'), findsNothing);
  });

  testWidgets('one the shop orders only once it is bought says so', (
    tester,
  ) async {
    await open(
      tester,
      saved: details(
        offers: [
          offer(1, shop: 'liberty', preOrder: true),
          offer(2, price: 9500, shop: 'almacen'),
          offer(3, inStock: false, preOrder: true),
        ],
        lowest: [lowest(.bottle, 80, 8000)],
      ),
    );
    expect(find.text('Liberty Niche Boutique'), findsOneWidget);
    expect(find.text('Almacén de Perfumes'), findsOneWidget);
    expect(find.text('Pré-encomenda'), findsNWidgets(2));
    expect(
      find.text(
        'Demora semanas a chegar: a loja só o encomenda depois da compra.',
      ),
      findsOneWidget,
    );
    expect(
      find.text('Portes não incluídos. Pode ter sido de uma pré-encomenda.'),
      findsOneWidget,
    );
  });

  testWidgets('a perfume that is gone, or did not open', (tester) async {
    final perfumes = FakePerfumes()..saved = null;
    await tester.pumpApp(perfumes: perfumes, at: '/perfume/9');
    expect(find.text('Este perfume já não está na lista.'), findsOneWidget);
    await tester.pumpApp(at: '/perfume/abc');
    expect(find.text('Este perfume já não está na lista.'), findsOneWidget);
  });

  testWidgets('a perfume joined with another opens the other one', (
    tester,
  ) async {
    final perfumes = FakePerfumes();
    await tester.pumpApp(perfumes: perfumes, at: '/perfume/7');
    perfumes.finish({}, 1);
    await tester.settle();
    expect(perfumes.refreshed, [7, 1]);
    expect(find.text("L'Interdit"), findsOneWidget);
  });

  // An overflow fails the test by itself.
  testWidgets('fits a small phone with text at 200 %', (tester) async {
    final perfumes = await open(
      tester,
      textScale: 2,
      size: const Size(320, 6000),
      saved: details(
        perfume: const Perfume(
          id: 1,
          brand: 'Victorio & Lucchino',
          name: 'Aguas Masculinas Elixir Negro Azabache Aguas Masculinas N 2',
          concentration: 'eau de toilette',
          gender: 'm',
          notes: PerfumeNotes(all: ['Bergamot', 'Patchouli', 'Sandalwood']),
        ),
        offers: [
          ..._offers,
          offer(9, type: .tester, shop: 'liberty', preOrder: true),
        ],
        lowest: [lowest(.bottle, 80, 8000), lowest(.tester, 80, 6900)],
      ),
    );
    perfumes.finish({'primor': .failed, 'pc': .reading});
    await tester.settle();
    expect(find.text('70,00\u00a0€'), findsNWidgets(2));
  });

  testWidgets('nothing saved and a shop not read: no false claims', (
    tester,
  ) async {
    final perfumes = await open(tester, saved: details());
    perfumes.finish({'primor': .paused, 'pc': .reading});
    await tester.settle();
    expect(
      find.text('Não foi possível ler os preços da Primor.'),
      findsOneWidget,
    );
    expect(find.textContaining('já está a ser lida'), findsOneWidget);
    expect(find.textContaining('última verificação'), findsNothing);
    expect(find.textContaining('Nenhuma loja'), findsNothing);
  });

  testWidgets('nothing saved and no answer: no false claims', (tester) async {
    final perfumes = await open(tester, saved: details());
    perfumes.refreshing.completeError(StateError('offline'));
    await tester.settle();
    expect(
      find.text('Não foi possível ler os preços das lojas.'),
      findsOneWidget,
    );
    expect(find.textContaining('última verificação'), findsNothing);
    expect(find.textContaining('Nenhuma loja'), findsNothing);
  });

  testWidgets('a page left open tells the age of its prices', (tester) async {
    final perfumes = await open(tester, saved: details(offers: [offer(1)]));
    perfumes.finish();
    await tester.settle();
    expect(find.text('Verificado há 3 min'), findsOneWidget);
    await tester.pump(const Duration(minutes: 10));
    expect(find.text('Verificado há 13 min'), findsOneWidget);

    // Put away for the night: the shops are read again on the way back.
    perfumes.refreshing = Completer();
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    await tester.pump(const Duration(hours: 8));
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.settle();
    expect(find.text('Verificado há 8 h'), findsOneWidget);
    expect(perfumes.refreshed, [1, 1]);
  });

  testWidgets('the cheapest is named, unless all are sold out', (tester) async {
    await open(tester);
    expect(onShelf('Mais barato'), findsOneWidget);
    await open(
      tester,
      saved: details(
        offers: [
          offer(1, inStock: false),
          offer(2, type: .tester, inStock: false),
        ],
      ),
    );
    expect(onShelf('Mais barato'), findsNothing);
  });

  test('a phone clock that is behind does not make a price fresh', () {
    final strings = lookupAppLocalizations(const Locale('pt'));
    final now = DateTime(2026, 12, 25, 10);
    String after(Duration later) => checkedText(strings, now.add(later), now);
    expect(after(const Duration(seconds: 30)), 'Verificado agora mesmo');
    expect(after(const Duration(days: 1)), 'Verificado a 26/12/2026');
  });

  testWidgets('a merged perfume takes the place of its old address', (
    tester,
  ) async {
    final reported = <Object?>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.navigation,
      (call) async {
        if (call.method == 'routeInformationUpdated') {
          final said = call.arguments as Map;
          reported.add((said['uri'], said['replace']));
        }
        return null;
      },
    );
    final perfumes = await open(tester);
    perfumes.finish({'primor': .updated}, 2);
    await tester.settle();
    expect(reported.last, ('/perfume/2', true));
  });
}
