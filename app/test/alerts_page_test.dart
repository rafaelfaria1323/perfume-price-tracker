import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:perfume_price_tracker/features/alerts/domain/device_push.dart';

import 'support/app.dart';
import 'support/fixtures.dart';

void main() {
  testWidgets('new alerts are counted, shown and then read', (tester) async {
    final alerts = FakeAlerts()
      ..alerts = [
        alert(3),
        alert(2, type: .giftSet, sizeMl: null),
        alert(1, type: .bottle, read: true, concentration: 'parfum'),
      ];
    await tester.pumpApp(
      alerts: alerts,
      perfumes: FakePerfumes()..saved = details(offers: [offer(1)]),
      size: const Size(320, 1600),
    );
    expect(tester.inNav('2'), findsOneWidget);
    await tester.tap(tester.inNav('Alertas'));
    await tester.settle();
    expect(find.text("L'Interdit"), findsNWidgets(3));
    expect(find.text('74,99\u00a0€'), findsNWidgets(3));
    expect(find.text('80\u00a0ml na Primor'), findsOneWidget);
    expect(find.text('Frasco, 80\u00a0ml na Primor'), findsOneWidget);
    expect(find.text('tamanho não indicado na Primor'), findsOneWidget);
    expect(find.text('Portes não incluídos nos preços.'), findsOneWidget);
    expect(find.text('Tester'), findsOneWidget);
    expect(find.text('Conjunto'), findsOneWidget);
    expect(find.text('Alerta de 25/12/2026'), findsNWidgets(3));
    // One name, two perfumes.
    expect(find.text('Eau de Parfum para mulher'), findsNWidgets(2));
    expect(find.text('Parfum para mulher'), findsOneWidget);
    expect(alerts.markedRead, [3, 2]);
    // Still told apart until the page is left.
    expect(find.text('Novo'), findsNWidgets(2));

    alerts.alerts = [for (final one in alerts.alerts) one.asRead];
    await tester.tap(find.text("L'Interdit").first);
    await tester.settle();
    expect(find.text('Onde comprar'), findsOneWidget);
    await tester.tap(find.byTooltip('Voltar'));
    await tester.settle();
    expect(tester.inNav('2'), findsNothing);
    await tester.tap(tester.inNav('Início'));
    await tester.settle();
    await tester.tap(tester.inNav('Alertas'));
    await tester.settle();
    expect(find.text('Alerta de 25/12/2026'), findsNWidgets(3));
    expect(find.text('Novo'), findsNothing);
  });

  testWidgets('an alert says when the shop still has to order it', (
    tester,
  ) async {
    final alerts = FakeAlerts()..alerts = [alert(2, preOrder: true), alert(1)];
    await tester.pumpApp(alerts: alerts, at: '/alerts');
    await tester.settle();
    expect(find.text('Pré-encomenda'), findsOneWidget);
  });

  testWidgets('one that arrives while the page is open is read too', (
    tester,
  ) async {
    final alerts = FakeAlerts();
    await tester.pumpApp(alerts: alerts, at: '/alerts');
    await tester.settle();
    alerts.alerts = [alert(5)];
    tester.binding
      ..handleAppLifecycleStateChanged(AppLifecycleState.inactive)
      ..handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.settle();
    expect(find.text('Novo'), findsOneWidget);
    expect(alerts.markedRead, [5]);
  });

  testWidgets('notifications are turned on and off here', (tester) async {
    final alerts = FakeAlerts();
    final push = FakePush();
    await tester.pumpApp(alerts: alerts, push: push, at: '/alerts');
    await tester.settle();
    expect(find.text('Ainda não há alertas.'), findsOneWidget);
    await tester.tap(find.text('Ativar notificações'));
    await tester.settle();
    expect(find.textContaining('estão ativas'), findsOneWidget);
    expect(alerts.devices, hasLength(1));
    await tester.tap(find.text('Desativar'));
    await tester.settle();
    expect(alerts.devices, isEmpty);

    push.refuses = true;
    await tester.tap(find.text('Ativar notificações'));
    await tester.settle();
    expect(find.textContaining('estão bloqueadas'), findsOneWidget);
    expect(find.textContaining('Não foi possível mudar'), findsOneWidget);
  });

  testWidgets('a test notification', (tester) async {
    final alerts = FakeAlerts();
    await tester.pumpApp(
      alerts: alerts,
      push: FakePush()..current = .on,
      at: '/alerts',
    );
    await tester.settle();
    await tester.tap(find.text('Enviar teste'));
    await tester.settle();
    expect(alerts.tested, hasLength(1));
    expect(find.textContaining('Teste enviado'), findsOneWidget);

    alerts.testError = StateError('gone');
    await tester.tap(find.text('Enviar teste'));
    await tester.settle();
    expect(find.textContaining('Teste enviado'), findsNothing);
    expect(find.textContaining('mais tarde'), findsOneWidget);

    alerts
      ..testError = null
      ..knowsDevice = false;
    await tester.tap(find.text('Enviar teste'));
    await tester.settle();
    expect(find.textContaining('volte a ativá-las'), findsOneWidget);
    expect(find.textContaining('estão ativas'), findsNothing);

    // Told once.
    await tester.tap(tester.inNav('Início'));
    await tester.settle();
    await tester.tap(tester.inNav('Alertas'));
    await tester.settle();
    expect(find.text('Enviar teste'), findsOneWidget);
    expect(find.textContaining('volte a ativá-las'), findsNothing);
  });

  testWidgets('what to do where notifications cannot work', (tester) async {
    for (final (status, words) in [
      (PushStatus.needsHomeScreen, 'Adicionar ao ecrã principal'),
      (PushStatus.unsupported, 'não tem notificações'),
    ]) {
      await tester.pumpApp(push: FakePush()..current = status, at: '/alerts');
      await tester.settle();
      expect(find.textContaining(words), findsOneWidget);
      expect(find.text('Ativar notificações'), findsNothing);
    }
  });

  testWidgets('signing out ends the notifications of who leaves', (
    tester,
  ) async {
    final alerts = FakeAlerts();
    final auth = FakeAuth();
    await tester.pumpApp(
      auth: auth,
      alerts: alerts,
      push: FakePush()..current = .on,
    );
    expect(alerts.devices, hasLength(1));
    await tester.tap(find.byTooltip('Opções'));
    await tester.settle();
    await tester.tap(find.text('Terminar sessão'));
    await tester.settle();
    expect(alerts.devices, isEmpty);
    expect(auth.signedIn, isFalse);
  });

  testWidgets('a tapped notification leads there after signing in', (
    tester,
  ) async {
    final auth = FakeAuth(signedIn: false);
    await tester.pumpApp(auth: auth, at: '/alerts');
    await tester.enterText(find.bySemanticsLabel('Email'), 'a@example.com');
    await tester.enterText(find.bySemanticsLabel('Palavra-passe'), 'secret');
    await tester.tap(find.text('Entrar'));
    await tester.settle();
    expect(find.text('Ainda não há alertas.'), findsOneWidget);
  });

  testWidgets('alerts that cannot be read', (tester) async {
    await tester.pumpApp(
      alerts: FakeAlerts()..error = StateError('offline'),
      at: '/alerts',
    );
    await tester.settle();
    expect(
      find.textContaining('Não foi possível abrir os alertas'),
      findsOneWidget,
    );
  });

  for (final language in ['pt', 'en']) {
    testWidgets('fits 320 px with text at 200 % ($language)', (tester) async {
      for (final (status, knowsDevice) in [
        for (final status in PushStatus.values) (status, true),
        (PushStatus.on, false),
      ]) {
        await tester.pumpApp(
          alerts: FakeAlerts()
            ..knowsDevice = knowsDevice
            ..alerts = [
              alert(1),
              alert(2, type: .giftSet, sizeMl: null, preOrder: true),
            ],
          push: FakePush()..current = status,
          at: '/alerts',
          textScale: 2,
          size: const Size(320, 4000),
          language: language,
        );
        await tester.settle();
        if (status == .on) {
          await tester.tap(
            find.text(language == 'pt' ? 'Enviar teste' : 'Send a test'),
          );
          await tester.settle();
        }
      }
    });
  }
}
