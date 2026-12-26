import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:perfume_price_tracker/features/perfume/domain/offer.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume_repository.dart';
import 'package:perfume_price_tracker/features/perfume/presentation/perfume_cubit.dart';

import 'support/fixtures.dart';

void main() {
  late FakePerfumes repository;
  late PerfumeCubit cubit;
  setUp(() {
    repository = FakePerfumes();
    cubit = PerfumeCubit(repository, 1);
  });
  Future<void> settle() => Future<void>.delayed(Duration.zero);

  test('shows the saved prices at once, then the fresh ones', () async {
    repository.saved = details(offers: [offer(1, price: 9000)]);
    unawaited(cubit.load());
    await settle();
    expect(cubit.state.status, PerfumeStatus.ready);
    expect(cubit.state.refreshing, isTrue);
    expect(cubit.state.visible.single.priceCents, 9000);

    repository.saved = details(offers: [offer(1, price: 8000)]);
    repository.finish();
    await settle();
    expect(cubit.state.refreshing, isFalse);
    expect(cubit.state.visible.single.priceCents, 8000);
    expect(cubit.state.notRefreshed, isEmpty);
  });

  test('a paused or failed shop keeps its offers and is named', () async {
    repository.saved = details(
      offers: [
        offer(1),
        offer(2, shop: 'pc'),
      ],
    );
    unawaited(cubit.load());
    await settle();
    repository.finish({'primor': .paused, 'pc': .failed});
    await settle();
    expect(cubit.state.visible, hasLength(2));
    expect(cubit.state.notRefreshed, {
      'primor': ShopStatus.paused,
      'pc': ShopStatus.failed,
    });
  });

  test('a shop being read by someone else is named too', () async {
    unawaited(cubit.load());
    await settle();
    repository.finish({'primor': .reading, 'pc': .fresh});
    await settle();
    expect(cubit.state.notRefreshed, {'primor': ShopStatus.reading});
  });

  test('when the refresh fails the saved prices stay', () async {
    repository.saved = details(offers: [offer(1)]);
    unawaited(cubit.load());
    await settle();
    repository.refreshing.completeError(StateError('offline'));
    await settle();
    expect(cubit.state.refreshFailed, isTrue);
    expect(cubit.state.refreshing, isFalse);
    expect(cubit.state.visible, hasLength(1));

    repository.refreshing = Completer();
    unawaited(cubit.refresh());
    expect(cubit.state.refreshFailed, isFalse);
    expect(cubit.state.refreshing, isTrue);
  });

  test('two refreshes at once ask the shops once', () async {
    unawaited(cubit.load());
    await settle();
    unawaited(cubit.refresh());
    await settle();
    expect(repository.refreshed, [1]);
  });

  test('a perfume that is not there is not refreshed', () async {
    repository.saved = null;
    await cubit.load();
    expect(cubit.state.status, PerfumeStatus.missing);
    expect(repository.refreshed, isEmpty);
  });

  test('a failure to open can be tried again', () async {
    repository.loadError = StateError('offline');
    await cubit.load();
    expect(cubit.state.status, PerfumeStatus.failed);
    repository.loadError = null;
    unawaited(cubit.load());
    await settle();
    expect(cubit.state.status, PerfumeStatus.ready);
  });

  test('two perfumes found to be one: says which one it is now', () async {
    cubit = PerfumeCubit(repository, 7);
    unawaited(cubit.load());
    await settle();
    repository.finish({'primor': .updated}, 1);
    await settle();
    expect(cubit.state.movedTo, 1);
  });

  test('a size and the types choose what is shown', () async {
    repository.saved = details(
      offers: [
        offer(1, size: 35),
        offer(2),
        offer(3, type: .tester),
      ],
    );
    unawaited(cubit.load());
    await settle();
    cubit.selectSize(80);
    expect(cubit.state.visible.map((o) => o.id), [2, 3]);
    cubit.toggleType(.tester);
    expect(cubit.state.visible.map((o) => o.id), [3]);
    cubit.toggleType(.bottle);
    expect(cubit.state.visible, hasLength(2));
    // Without testers in the other size, that choice is let go of.
    cubit.selectSize(35);
    expect(cubit.state.chosen, {OfferType.bottle});
    cubit.toggleType(.bottle);
    cubit.selectSize(null);
    expect(cubit.state.visible, hasLength(3));
  });

  test('a chosen size that is gone after the refresh is let go', () async {
    repository.saved = details(offers: [offer(1, size: 35), offer(2)]);
    unawaited(cubit.load());
    await settle();
    cubit.selectSize(35);
    repository.saved = details(offers: [offer(2)]);
    repository.finish();
    await settle();
    expect(cubit.state.sizeMl, isNull);
    expect(cubit.state.visible, hasLength(1));
  });

  test('a chosen type that is gone after the refresh is let go', () async {
    repository.saved = details(
      offers: [
        offer(1),
        offer(2, type: .tester),
      ],
    );
    unawaited(cubit.load());
    await settle();
    cubit.toggleType(.tester);
    repository.saved = details(offers: [offer(1)]);
    repository.finish();
    await settle();
    expect(cubit.state.chosen, isEmpty);
    expect(cubit.state.visible, hasLength(1));
  });

  test('how far the cheapest is above the lowest of its own kind', () async {
    repository.saved = details(
      offers: [
        offer(1, type: .tester, price: 7000),
        offer(2, price: 9000),
        offer(3, type: .refill, price: 8000),
      ],
      lowest: [
        lowest(null, 80, 5000),
        lowest(.tester, 50, 4000),
        lowest(.tester, 80, 6900),
        lowest(.refill, 80, 8000),
      ],
    );
    repository.points = {
      80: [
        point(1, 6900, .tester),
        point(2, 7000, .tester),
        point(1, 9000),
        point(2, 9000),
        point(2, 8000, .refill),
      ],
    };
    unawaited(cubit.load());
    await settle();
    cubit.selectSize(80);
    await settle();
    expect(cubit.state.aboveLowest, (type: OfferType.tester, cents: 100));
    // Never seen: nothing to say.
    cubit.toggleType(.bottle);
    expect(cubit.state.aboveLowest, isNull);
    // Only seen today: its own lowest, which says nothing.
    cubit
      ..toggleType(.bottle)
      ..toggleType(.refill);
    expect(cubit.state.aboveLowest, isNull);
  });

  test('after a refresh, the other sizes are read again too', () async {
    repository
      ..saved = details(offers: [offer(1), offer(2, size: 50)])
      ..points = {
        80: [point(1, 9000), point(2, 8000)],
        50: [point(1, 6000), point(2, 6000)],
      };
    unawaited(cubit.load());
    await settle();
    cubit.selectSize(50);
    await settle();
    cubit.selectSize(80);
    repository
      ..points = {
        80: [point(3, 7000)],
        50: [point(3, 5000)],
      }
      ..finish();
    await settle();
    cubit.selectSize(50);
    await settle();
    expect(cubit.state.history!.last.day, 3);
  });

  test('leaving the page before the answer is fine', () async {
    unawaited(cubit.load());
    await settle();
    await cubit.close();
    repository.finish();
    await settle();
  });

  test('a refresh whose answer is lost shows what was saved', () async {
    repository.saved = details(offers: [offer(1, price: 9000)]);
    unawaited(cubit.load());
    await settle();
    repository.saved = details(offers: [offer(1, price: 5000)]);
    repository.refreshing.completeError(StateError('connection lost'));
    await settle();
    expect(cubit.state.refreshFailed, isTrue);
    expect(cubit.state.visible.single.priceCents, 5000);
  });

  test('a perfume gone during the refresh is missing', () async {
    for (final lost in [true, false]) {
      repository = FakePerfumes();
      cubit = PerfumeCubit(repository, 1);
      unawaited(cubit.load());
      await settle();
      repository.saved = null;
      if (lost) {
        repository.refreshing.completeError(StateError('404'));
      } else {
        repository.finish();
      }
      await settle();
      expect(cubit.state.status, PerfumeStatus.missing);
    }
  });

  test('back after six hours the shops are asked again, not before', () async {
    var now = DateTime(2026, 12, 25, 10);
    await withClock(Clock(() => now), () async {
      unawaited(cubit.load());
      await settle();
      repository.finish();
      await settle();
      now = DateTime(2026, 12, 25, 15, 59);
      unawaited(cubit.refreshIfOld());
      expect(repository.refreshed, [1]);
      now = DateTime(2026, 12, 25, 16);
      unawaited(cubit.refreshIfOld());
      expect(repository.refreshed, [1, 1]);
    });
  });

  test('what counts is the age of the prices, tried once an hour', () async {
    var now = DateTime(2026, 12, 25, 10);
    await withClock(Clock(() => now), () async {
      repository.saved = details(
        offers: [
          offer(1, age: const Duration(hours: 5)),
          offer(2),
        ],
      );
      unawaited(cubit.load());
      await settle();
      repository.finish();
      await settle();
      now = DateTime(2026, 12, 25, 10, 59);
      unawaited(cubit.refreshIfOld());
      expect(repository.refreshed, [1]);
      now = DateTime(2026, 12, 25, 11);
      unawaited(cubit.refreshIfOld());
      expect(repository.refreshed, [1, 1]);
    });
  });

  test('the history of the chosen size, or the only one', () async {
    repository
      ..saved = details(offers: [offer(1), offer(2, size: 50)])
      ..points = {
        80: [point(1, 9000), point(2, 8000)],
      };
    unawaited(cubit.load());
    await settle();
    expect(cubit.state.shownSize, isNull);
    expect(cubit.state.history, isNull);
    cubit.selectSize(80);
    await settle();
    expect(cubit.state.history!.isEnough, isTrue);
    cubit.selectSize(50);
    await settle();
    expect(cubit.state.history!.isEnough, isFalse);
    // Read again with the prices: there is one more day now.
    cubit.selectSize(80);
    repository
      ..saved = details(offers: [offer(1)])
      ..points = {
        80: [point(1, 9000), point(2, 8000), point(3, 7000)],
      }
      ..finish();
    await settle();
    expect(cubit.state.shownSize, 80);
    expect(cubit.state.history!.last.day, 3);
  });

  test('a history that cannot be read is no reason to fail', () async {
    repository
      ..saved = details(offers: [offer(1)])
      ..historyError = StateError('offline');
    unawaited(cubit.load());
    await settle();
    expect(cubit.state.status, PerfumeStatus.ready);
    expect(cubit.state.history, isNull);
  });

  test('back on a page that never opened does nothing', () async {
    repository.saved = null;
    await cubit.load();
    await cubit.refreshIfOld();
    expect(repository.refreshed, isEmpty);
  });
}
