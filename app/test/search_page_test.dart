import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:perfume_price_tracker/core/widgets.dart';
import 'package:perfume_price_tracker/features/auth/domain/auth_repository.dart';
import 'package:perfume_price_tracker/features/search/domain/search_repository.dart';

import 'support/app.dart';
import 'support/fixtures.dart';

final _results = [
  PerfumeSummary(
    id: 1,
    brand: 'Givenchy',
    name: "L'Interdit",
    concentration: 'eau de parfum',
    gender: 'w',
    lowest: LowestOffer(
      cents: 7000,
      type: .tester,
      sizeMl: 80,
      deliveryKnown: false,
      checkedAt: DateTime(2026, 6, 1, 12),
    ),
  ),
  const PerfumeSummary(
    id: 2,
    name:
        'Victorio Lucchino Aguas Masculinas Elixir Negro Azabache '
        'Aguas Masculinas N 2',
    concentration: 'eau de toilette',
  ),
];

void main() {
  testWidgets('a visitor signs in, then sees what they came for', (
    tester,
  ) async {
    final auth = FakeAuth(signedIn: false);
    await tester.pumpApp(auth: auth, at: '/perfume/1');
    expect(find.text('Entrar'), findsOneWidget);
    expect(find.text("L'Interdit"), findsNothing);

    await tester.tap(find.text('Entrar'));
    await tester.pump();
    expect(find.text('Escreva o email e a palavra-passe.'), findsOneWidget);

    await tester.enterText(find.bySemanticsLabel('Email'), 'a@example.com');
    await tester.enterText(find.bySemanticsLabel('Palavra-passe'), 'secret');
    auth.error = const SignInRefused();
    await tester.tap(find.text('Entrar'));
    await tester.pump();
    expect(find.text('Email ou palavra-passe errados.'), findsOneWidget);

    auth.error = const SignInBlocked();
    await tester.tap(find.text('Entrar'));
    await tester.pump();
    expect(find.textContaining('Espere um pouco'), findsOneWidget);

    auth.error = StateError('offline');
    await tester.tap(find.text('Entrar'));
    await tester.pump();
    expect(find.textContaining('Verifique a ligação'), findsOneWidget);

    auth.error = null;
    await tester.tap(find.text('Entrar'));
    await tester.settle();
    expect(find.text("L'Interdit"), findsOneWidget);
  });

  testWidgets('a visitor to the search lands on the sign-in', (tester) async {
    await tester.pumpApp(auth: FakeAuth(signedIn: false));
    expect(find.text('Palavra-passe'), findsWidgets);
    expect(find.text('Nome ou marca'), findsNothing);
  });

  testWidgets('results say what their price is for', (tester) async {
    await tester.pumpApp(search: FakeSearch()..results = _results);
    expect(find.textContaining('quem o vende mais barato'), findsOneWidget);
    await tester.searchFor('interdit');
    expect(find.text("L'Interdit"), findsOneWidget);
    expect(find.text('Givenchy'), findsOneWidget);
    expect(find.text('Eau de Parfum para mulher'), findsOneWidget);
    expect(find.text('desde 70,00\u00a0€'), findsOneWidget);
    expect(find.byType(TypeTag), findsOneWidget);
    expect(find.text('Tester'), findsOneWidget);
    expect(find.text('80\u00a0ml, portes desconhecidos'), findsOneWidget);
    expect(find.text('Verificado a 01/06/2026'), findsOneWidget);
    expect(find.textContaining('até 30 resultados'), findsNothing);
    expect(find.text('Abra para ver os preços'), findsOneWidget);
  });

  testWidgets('a result opens its page and back keeps the search', (
    tester,
  ) async {
    final search = FakeSearch()..results = _results;
    await tester.pumpApp(
      search: search,
      perfumes: FakePerfumes()..saved = details(offers: [offer(1)]),
    );
    await tester.searchFor('interdit');
    await tester.tap(find.text("L'Interdit"));
    await tester.settle();
    expect(find.text('Onde comprar'), findsOneWidget);
    // Opening it read its price.
    search.results = [
      PerfumeSummary(
        id: 1,
        name: "L'Interdit",
        concentration: 'eau de parfum',
        lowest: LowestOffer(
          cents: 6500,
          type: .bottle,
          sizeMl: 80,
          deliveryKnown: true,
          checkedAt: DateTime.now(),
        ),
      ),
    ];
    await tester.tap(find.byTooltip('Voltar à pesquisa'));
    await tester.settle();
    expect(find.text('Onde comprar'), findsNothing);
    expect(find.text('desde 65,00\u00a0€'), findsOneWidget);
  });

  testWidgets('nothing found, and a failure tried again', (tester) async {
    final search = FakeSearch();
    await tester.pumpApp(search: search);
    await tester.searchFor('xyz');
    expect(find.text('Nenhum perfume com “xyz”.'), findsOneWidget);
    search.error = StateError('offline');
    await tester.searchFor('dior');
    expect(
      find.text('Não foi possível pesquisar. Verifique a ligação.'),
      findsOneWidget,
    );
    search
      ..error = null
      ..results = _results;
    await tester.tap(find.text('Tentar de novo'));
    await tester.pump();
    await tester.pump();
    expect(find.text("L'Interdit"), findsOneWidget);
  });

  testWidgets('the language changes and is kept; signing out leaves', (
    tester,
  ) async {
    await tester.pumpApp();
    await tester.tap(find.byTooltip('Opções'));
    await tester.settle();
    await tester.tap(find.text('English'));
    await tester.settle();
    expect(find.text('Name or brand'), findsOneWidget);
    await tester.tap(find.byTooltip('Options'));
    await tester.settle();
    await tester.tap(find.text('Sign out'));
    await tester.settle();
    expect(find.text('Sign in'), findsOneWidget);
  });

  // An overflow fails the test by itself.
  testWidgets('fits a small phone with text at 200 %', (tester) async {
    final auth = FakeAuth(signedIn: false);
    await tester.pumpApp(auth: auth, textScale: 2);
    expect(find.text('Entrar'), findsOneWidget);
    await auth.signIn('', '');
    await tester.settle();
    expect(find.text('Nome ou marca'), findsOneWidget);
  });

  testWidgets('results fit a small phone with text at 200 %', (tester) async {
    await tester.pumpApp(
      search: FakeSearch()..results = _results,
      textScale: 2,
    );
    await tester.searchFor('interdit');
    expect(find.text("L'Interdit"), findsOneWidget);
  });

  testWidgets('a full list says there may be more', (tester) async {
    await tester.pumpApp(
      search: FakeSearch()
        ..results = [
          for (var id = 1; id <= 30; id++)
            PerfumeSummary(id: id, name: 'P$id', concentration: 'parfum'),
        ],
      size: const Size(320, 4000),
    );
    await tester.searchFor('dior');
    expect(find.textContaining('até 30 resultados'), findsOneWidget);
  });
}
