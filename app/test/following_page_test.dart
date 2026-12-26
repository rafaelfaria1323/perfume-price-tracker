import 'dart:async';
import 'dart:ui' show SemanticsAction;

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:perfume_price_tracker/features/perfume/presentation/price_history_chart.dart';

import 'support/app.dart';
import 'support/fixtures.dart';

void main() {
  FakePerfumes perfumes() =>
      FakePerfumes()..saved = details(offers: [offer(1), offer(2, size: 50)]);

  testWidgets('the heart: a target, a size and the types', (tester) async {
    final follows = FakeFollows();
    await tester.pumpApp(
      perfumes: perfumes(),
      follows: follows,
      at: '/perfume/1',
      size: const Size(320, 1600),
    );
    await tester.tap(find.byTooltip('Seguir'));
    await tester.settle();

    await tester.enterText(find.byType(TextField), 'muito');
    await tester.tap(find.widgetWithText(FilledButton, 'Seguir'));
    await tester.settle();
    expect(find.textContaining('por exemplo 74,99'), findsOneWidget);
    expect(follows.follows, isEmpty);

    await tester.enterText(find.byType(TextField), '70');
    await tester.tap(find.widgetWithText(ChoiceChip, '50\u00a0ml').last);
    await tester.tap(find.widgetWithText(FilterChip, 'Recarga'));
    await tester.settle();
    follows.error = StateError('offline');
    await tester.tap(find.widgetWithText(FilledButton, 'Seguir'));
    await tester.settle();
    expect(find.textContaining('Não foi possível guardar'), findsOneWidget);

    follows.error = null;
    await tester.tap(find.widgetWithText(FilledButton, 'Seguir'));
    await tester.settle();
    expect(find.text('Seguir este perfume'), findsNothing);
    expect(
      follows.follows.single.choice,
      choice(
        sizeMl: 50,
        targetCents: 7000,
        types: {.bottle, .tester, .giftSet},
      ),
    );

    // What was chosen is there to change; an emptied target stays empty.
    await tester.tap(find.byTooltip('A seguir. Alterar'));
    await tester.settle();
    expect(find.text('70,00'), findsOneWidget);
    await tester.enterText(find.byType(TextField), '');
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    await tester.settle();
    expect(find.text('70,00'), findsNothing);
    await tester.tap(find.text('Deixar de seguir'));
    await tester.settle();
    expect(follows.follows, isEmpty);
    expect(find.byTooltip('Seguir'), findsOneWidget);
  });

  testWidgets('no type at all is not something to follow', (tester) async {
    final follows = FakeFollows()
      ..follows = [
        follow(1, types: {.tester}),
      ];
    await tester.pumpApp(
      perfumes: perfumes(),
      follows: follows,
      at: '/perfume/1',
      size: const Size(320, 1600),
    );
    await tester.tap(find.byTooltip('A seguir. Alterar'));
    await tester.settle();
    await tester.tap(find.widgetWithText(FilterChip, 'Tester'));
    await tester.settle();
    await tester.tap(find.text('Guardar'));
    await tester.settle();
    expect(find.text('Escolha pelo menos um tipo.'), findsOneWidget);
    expect(follows.follows.single.choice.types, isNotEmpty);
  });

  testWidgets('the list: what each is followed for, and back to it', (
    tester,
  ) async {
    final follows = FakeFollows()
      ..follows = [
        follow(1, targetCents: 7500, lowestCents: 7499),
        follow(
          2,
          name: 'Rouge',
          targetCents: 6000,
          lowestCents: 6990,
          preOrder: true,
        ),
        follow(3, name: 'Absolu', sizeMl: 80, types: {.tester}),
      ];
    await tester.pumpApp(
      perfumes: perfumes(),
      follows: follows,
      size: const Size(320, 1600),
    );
    await tester.tap(tester.inNav('A seguir'));
    await tester.settle();
    expect(
      find.text('3 perfumes. Portes não incluídos nos preços.'),
      findsOneWidget,
    );
    expect(find.text('Alvo atingido'), findsOneWidget);
    expect(find.text('75,00\u00a0€'), findsOneWidget);
    expect(
      find.text('9,90\u00a0€ acima do alvo de 60,00\u00a0€'),
      findsOneWidget,
    );
    expect(find.text('Sem preço-alvo, 80\u00a0ml, Tester'), findsOneWidget);
    expect(find.text('Verificado há 2 h'), findsNWidgets(2));
    expect(find.text('Pré-encomenda'), findsOneWidget);
    expect(find.textContaining('Sem preços, neste momento'), findsOneWidget);

    await tester.tap(find.text('Rouge'));
    await tester.settle();
    expect(find.text('Onde comprar'), findsOneWidget);
    // Changed there: the list is read again.
    follows.follows = [follow(3, name: 'Absolu')];
    await tester.tap(find.byTooltip('Voltar'));
    await tester.settle();
    expect(find.text('Absolu'), findsOneWidget);
    expect(find.text('Rouge'), findsNothing);
    expect(find.textContaining('1 perfume.'), findsOneWidget);
  });

  testWidgets('the target, on the page of the perfume, and what is cheapest', (
    tester,
  ) async {
    await tester.pumpApp(
      perfumes: FakePerfumes()
        ..saved = details(
          offers: [
            offer(1),
            offer(2, type: .tester, price: 7000),
          ],
        ),
      follows: FakeFollows()..follows = [follow(1, targetCents: 7500)],
      at: '/perfume/1',
      size: const Size(320, 1800),
    );
    expect(find.text('Alvo: 75,00\u00a0€, atingido'), findsOneWidget);
    expect(find.text('Qualquer tamanho, todos os tipos'), findsOneWidget);
    expect(
      find.text('Tester de 80\u00a0ml na Primor, a 70,00\u00a0€'),
      findsOneWidget,
    );
    // On the card, and on the two offers.
    expect(find.text('Verificado há 3 min'), findsNWidgets(3));
    await tester.tap(find.text('Alterar'));
    await tester.settle();
    expect(find.text('Verificado há 3 min'), findsNWidgets(4));
    expect(
      find.textContaining('esta escolha: tester de 80\u00a0ml, 70,00\u00a0€'),
      findsOneWidget,
    );
    await tester.tap(find.widgetWithText(FilterChip, 'Tester'));
    await tester.settle();
    expect(
      find.textContaining('esta escolha: frasco de 80\u00a0ml, 90,00\u00a0€'),
      findsOneWidget,
    );
    await tester.tap(find.widgetWithText(FilterChip, 'Frasco'));
    await tester.settle();
    expect(find.textContaining('esta escolha'), findsNothing);
  });

  testWidgets('an empty list, and one that cannot be read', (tester) async {
    await tester.pumpApp(at: '/following');
    await tester.settle();
    expect(find.textContaining('toque no coração'), findsOneWidget);
    final follows = FakeFollows()..error = StateError('offline');
    await tester.pumpApp(follows: follows, at: '/following');
    await tester.settle();
    expect(
      find.textContaining('Não foi possível abrir a lista'),
      findsOneWidget,
    );
    follows.error = null;
    await tester.tap(find.text('Tentar de novo'));
    await tester.settle();
    expect(find.textContaining('toque no coração'), findsOneWidget);
  });

  testWidgets('the history of the chosen size, and of a touched day', (
    tester,
  ) async {
    await tester.pumpApp(
      perfumes: perfumes()
        ..points = {
          80: [
            point(1, 9000),
            point(2, 8000),
            point(3, 8000),
            point(3, 7000, .tester),
          ],
        },
      at: '/perfume/1',
      size: const Size(320, 3000),
    );
    expect(find.textContaining('Escolha um tamanho'), findsOneWidget);
    await tester.tap(find.widgetWithText(ChoiceChip, '80\u00a0ml'));
    await tester.settle();
    final chart = find.byType(PriceHistoryChart);
    Finder inChart(String text) =>
        find.descendant(of: chart, matching: find.text(text));
    // The last day, and as the end of the scale.
    expect(inChart('03/12/2026'), findsNWidgets(2));
    expect(inChart('80,00\u00a0€'), findsOneWidget);
    expect(inChart('70,00\u00a0€'), findsOneWidget);

    await tester.tapAt(tester.getTopRight(chart) + const Offset(-200, 40));
    await tester.settle();
    expect(find.text('01/12/2026'), findsNWidgets(2));
    expect(inChart('90,00\u00a0€'), findsOneWidget);
    expect(inChart('sem preço'), findsOneWidget);

    await tester.tap(find.widgetWithText(ChoiceChip, '50\u00a0ml'));
    await tester.settle();
    expect(find.text('Sem preços para mostrar.'), findsOneWidget);
  });

  testWidgets('a sheet closed while it saves takes nothing with it', (
    tester,
  ) async {
    final follows = FakeFollows();
    await tester.pumpApp(
      perfumes: perfumes(),
      follows: follows,
      at: '/perfume/1',
      size: const Size(320, 1600),
    );
    await tester.tap(find.byTooltip('Seguir'));
    await tester.settle();
    final saving = follows.saving = Completer();
    await tester.tap(find.widgetWithText(FilledButton, 'Seguir'));
    await tester.pump();
    await tester.tapAt(const Offset(10, 10));
    await tester.pump(const Duration(milliseconds: 50));
    saving.complete();
    await tester.settle();
    expect(find.text('Seguir este perfume'), findsNothing);
    expect(find.text('Onde comprar'), findsOneWidget);
    expect(find.byTooltip('A seguir. Alterar'), findsOneWidget);
  });

  testWidgets('the chart can be read out, day by day', (tester) async {
    final handle = tester.ensureSemantics();
    await tester.pumpApp(
      perfumes: perfumes()
        ..saved = details(offers: [offer(1)])
        ..points = {
          80: [point(1, 9000), point(2, 8000)],
        },
      at: '/perfume/1',
      size: const Size(320, 3000),
    );
    final chart = find.semantics.byValue('02/12/2026: Frasco 80,00\u00a0€');
    expect(chart, findsOne);
    tester.semantics.performAction(chart, SemanticsAction.decrease);
    await tester.settle();
    expect(find.semantics.byValue('01/12/2026: Frasco 90,00\u00a0€'), findsOne);
    handle.dispose();
  });

  for (final language in ['pt', 'en']) {
    testWidgets('everything fits 320 px with text at 200 % ($language)', (
      tester,
    ) async {
      final follows = FakeFollows()
        ..follows = [
          follow(
            1,
            targetCents: 123456,
            sizeMl: 80,
            lowestCents: 123400,
            preOrder: true,
          ),
        ];
      final saved = perfumes()
        ..points = {
          80: [point(1, 123400), point(2, 80000, .refill)],
        };
      await tester.pumpApp(
        textScale: 2,
        size: const Size(320, 6000),
        language: language,
      );
      for (final at in ['/', '/following', '/perfume/1']) {
        await tester.pumpApp(
          perfumes: saved,
          follows: follows,
          at: at,
          textScale: 2,
          size: const Size(320, 6000),
          language: language,
        );
        await tester.settle();
      }
      await tester.tap(find.widgetWithText(ChoiceChip, '80\u00a0ml'));
      await tester.settle();
      expect(find.byType(PriceHistoryChart), findsOneWidget);
      await tester.tap(find.byIcon(Icons.favorite));
      await tester.settle();
      expect(find.byType(TextField), findsOneWidget);
    });
  }
}
