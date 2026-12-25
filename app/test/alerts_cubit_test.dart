import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:perfume_price_tracker/core/app_language.dart';
import 'package:perfume_price_tracker/features/alerts/domain/device_push.dart';
import 'package:perfume_price_tracker/features/alerts/presentation/alerts_cubit.dart';

import 'support/fixtures.dart';

void main() {
  late FakeAlerts repository;
  late FakePush push;
  late AppLanguage language;
  late AlertsCubit cubit;
  setUp(() {
    repository = FakeAlerts();
    push = FakePush();
    language = .portuguese;
    cubit = AlertsCubit(repository, push, () => language);
  });

  test('new ones are counted, then marked read once', () async {
    repository.alerts = [alert(2), alert(1, read: true)];
    await cubit.load();
    expect(cubit.state.unread, 1);
    await cubit.markRead();
    expect(repository.markedRead, [2]);
    expect(cubit.state.unread, 0);
    await cubit.markRead();
    expect(repository.markedRead, [2]);
  });

  test('marking that did not arrive leaves them new', () async {
    repository.alerts = [alert(1)];
    await cubit.load();
    repository.error = StateError('offline');
    await cubit.markRead();
    expect(cubit.state.unread, 1);
    await cubit.load();
    expect(cubit.state.status, AlertsStatus.ready);
  });

  test('turned on and off on this device', () async {
    await cubit.load();
    expect(cubit.state.push, PushStatus.off);
    await cubit.turnOn();
    expect(cubit.state.push, PushStatus.on);
    expect(push.key, 'key');
    expect(repository.devices, {'https://push.example/1': 'pt'});
    await cubit.turnOff();
    expect(cubit.state.push, PushStatus.off);
    expect(repository.devices, isEmpty);
  });

  test('a test goes to this device and says how it went', () async {
    push.current = .on;
    await cubit.load();
    await cubit.test();
    expect(repository.tested, ['https://push.example/1']);
    expect(cubit.state.test, PushTest.sent);

    repository.testError = StateError('gone');
    final again = cubit.test();
    expect(cubit.state.test, PushTest.sending);
    await cubit.test();
    await again;
    expect(repository.tested, hasLength(2), reason: 'one at a time');
    expect(cubit.state.test, PushTest.failed);

    await cubit.turnOff();
    expect(cubit.state.test, PushTest.none);
  });

  test('a device the server never heard of is saved before its test', () async {
    push.current = .on;
    repository.keyError = StateError('offline');
    await cubit.load();
    expect(repository.devices, isEmpty);
    repository.keyError = null;
    await cubit.test();
    expect(repository.devices, hasLength(1));
    expect(cubit.state.test, PushTest.sent);
  });

  test('a test that ends after signing out says nothing', () async {
    push.current = .on;
    await cubit.load();
    final late = cubit.test();
    cubit.clear();
    await late;
    expect(cubit.state.test, PushTest.none);
  });

  test('a refusal says so, and what the browser says now', () async {
    await cubit.load();
    push.refuses = true;
    await cubit.turnOn();
    expect(cubit.state.push, PushStatus.denied);
    expect(cubit.state.pushFailed, isTrue);
    expect(cubit.state.pushBusy, isFalse);
  });

  test('saved nowhere means not on', () async {
    await cubit.load();
    repository.error = StateError('offline');
    await cubit.turnOn();
    expect(cubit.state.push, PushStatus.off);
    expect(cubit.state.pushFailed, isTrue);
  });

  test('a device that has them on follows the account and language', () async {
    push.current = .on;
    await cubit.load();
    expect(repository.devices, {'https://push.example/1': 'pt'});
    language = .english;
    await cubit.languageChanged();
    expect(repository.devices, {'https://push.example/1': 'en'});
    await cubit.leaving();
    expect(repository.devices, isEmpty);
    // The next to sign in here has them on again, for their own alerts.
    cubit.clear();
    await cubit.load();
    expect(repository.devices, {'https://push.example/1': 'en'});
  });

  test(
    'leaving while this device is still being saved, or it was not',
    () async {
      push.current = .on;
      final loading = cubit.load();
      repository.saving = Completer();
      await Future<void>.delayed(Duration.zero);
      final leaving = cubit.leaving();
      repository.saving!.complete();
      await leaving;
      await loading;
      expect(repository.devices, isEmpty);

      // Saved at an earlier start; this time there was no answer.
      repository
        ..saving = null
        ..devices['https://push.example/1'] = 'pt'
        ..keyError = StateError('offline');
      cubit.clear();
      await cubit.load();
      await cubit.leaving();
      expect(repository.devices, isEmpty);
    },
  );

  test('leaving that took too long leaves the next account alone', () async {
    push.current = .on;
    final hung = repository.saving = Completer();
    unawaited(cubit.load());
    await Future<void>.delayed(Duration.zero);
    final leaving = cubit.leaving();
    cubit.clear();
    repository.saving = null;
    await cubit.load();
    hung.complete();
    await leaving;
    expect(repository.devices, hasLength(1));
  });

  test('a device saved for who has left is saved again for the next', () async {
    push.current = .on;
    repository.saving = Completer();
    final late = cubit.load();
    await Future<void>.delayed(Duration.zero);
    cubit.clear();
    repository.saving!.complete();
    await late;
    repository
      ..saving = null
      ..devices.clear();
    await cubit.load();
    expect(repository.devices, hasLength(1));
  });

  test('the browser is asked before anything else, straight from the tap', () {
    repository.error = StateError('offline');
    unawaited(cubit.turnOn());
    expect(push.asked, isTrue);
  });

  test('leaving is never stopped by the connection', () async {
    push.current = .on;
    await cubit.load();
    repository.error = StateError('offline');
    await cubit.leaving();
  });
}
