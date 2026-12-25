import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume_repository.dart';

import 'support/app.dart';
import 'support/fixtures.dart';

final _offers = [
  offer(1, type: .tester, price: 7000, delivery: 499),
  offer(2, price: 8750, age: const Duration(hours: 5)),
  offer(3, price: 2000, delivery: null, size: 35, shop: 'pc'),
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
    expect(find.text('74,99\u00a0€'), findsOneWidget);
    expect(find.text('70,00\u00a0€ + 4,99\u00a0€ de portes'), findsOneWidget);
    expect(find.text('portes desconhecidos'), findsOneWidget);
    expect(find.text('portes grátis'), findsNWidgets(3));
    expect(find.text('Verificado há 3 min'), findsNWidgets(4));
    expect(find.text('Verificado há 5 h'), findsOneWidget);
    expect(find.text('Esgotado'), findsOneWidget);
    expect(find.text('EDP 50 ml + leite corporal 75 ml'), findsOneWidget);
    expect(
      find.text('Perfumes & Companhia, tamanho não indicado'),
      findsOneWidget,
    );
    // Once on its offer, once on its filter; a bottle only on the filter.
    for (final type in ['Tester', 'Conjunto', 'Recarga']) {
      expect(find.text(type), findsNWidgets(2), reason: type);
    }
    expect(find.text('Frasco'), findsOneWidget);
  });

  testWidgets('a size and a type choose the offers; the label follows', (
    tester,
  ) async {
    await open(tester);
    await tester.tap(find.text('80\u00a0ml').last);
    await tester.settle();
    expect(find.text('20,00\u00a0€'), findsNothing);
    expect(find.text('74,99\u00a0€'), findsOneWidget);
    expect(find.text('80\u00a0ml'), findsNWidgets(2));
    await tester.tap(find.text('Tester').first);
    await tester.settle();
    expect(find.text('74,99\u00a0€'), findsNothing);
    expect(find.text('87,50\u00a0€'), findsOneWidget);
  });

  testWidgets('a hidden type can always be shown again', (tester) async {
    final perfumes = await open(
      tester,
      saved: details(
        offers: [
          offer(1),
          offer(2, type: .tester),
        ],
      ),
    );
    await tester.tap(find.text('Frasco'));
    await tester.settle();
    perfumes
      ..saved = details(offers: [offer(1, price: 4000)])
      ..finish();
    await tester.settle();
    expect(find.text('Nenhuma oferta com estes filtros.'), findsOneWidget);
    await tester.tap(find.text('Frasco'));
    await tester.settle();
    expect(find.text('40,00\u00a0€'), findsOneWidget);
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
    expect(find.text('74,99\u00a0€'), findsOneWidget);
    expect(find.text('Verificado há 3 min'), findsNWidgets(4));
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

  testWidgets('notes with their source, and the lowest prices', (tester) async {
    await open(
      tester,
      saved: details(
        perfume: const Perfume(
          id: 1,
          name: "L'Interdit",
          concentration: 'eau de parfum',
          notes: PerfumeNotes(
            family: 'Floral',
            top: ['Pear', 'Bergamot'],
            base: ['Patchouli'],
            page: 'https://www.scento.com/perfume/x',
          ),
        ),
        offers: _offers,
        lowest: [lowest(.bottle, 80, 8000), lowest(.tester, 80, 6900)],
      ),
    );
    expect(find.text('Pear, Bergamot'), findsOneWidget);
    expect(find.text('Coração'), findsNothing);
    expect(find.text('Ver no Scento'), findsOneWidget);
    expect(find.text('Tester, 80\u00a0ml'), findsOneWidget);
    expect(find.text('69,00\u00a0€ a 20/12/2026'), findsOneWidget);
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
        offers: _offers,
        lowest: [lowest(.bottle, 80, 8000), lowest(.tester, 80, 6900)],
      ),
    );
    perfumes.finish({'primor': .failed, 'pc': .reading});
    await tester.settle();
    expect(find.text('74,99\u00a0€'), findsOneWidget);
  });
}
