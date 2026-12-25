import 'package:flutter_test/flutter_test.dart';
import 'package:perfume_price_tracker/features/perfume/domain/offer.dart';
import 'package:perfume_price_tracker/features/follows/presentation/follows_cubit.dart';

import 'support/fixtures.dart';

void main() {
  late FakeFollows repository;
  late FollowsCubit cubit;
  setUp(() {
    repository = FakeFollows();
    cubit = FollowsCubit(repository);
  });

  test('a perfume is followed, changed and left', () async {
    await cubit.load();
    expect(cubit.state.of(1), isNull);
    expect(await cubit.save(1, choice(targetCents: 7000)), isTrue);
    expect(cubit.state.of(1)!.choice, choice(targetCents: 7000));
    expect(await cubit.save(1, choice(sizeMl: 80, types: {.tester})), isTrue);
    expect(cubit.state.follows, hasLength(1));
    expect(cubit.state.of(1)!.choice.types, {OfferType.tester});
    expect(await cubit.remove(1), isTrue);
    expect(cubit.state.follows, isEmpty);
  });

  test('a change that did not arrive changes nothing', () async {
    repository.follows = [follow(1)];
    await cubit.load();
    repository.error = StateError('offline');
    expect(await cubit.save(1, choice(targetCents: 1)), isFalse);
    expect(await cubit.remove(1), isFalse);
    expect(cubit.state.status, FollowsStatus.ready);
    expect(cubit.state.of(1)!.choice.targetCents, isNull);
  });

  test('no list at all says so; an earlier list stays', () async {
    repository.error = StateError('offline');
    await cubit.load();
    expect(cubit.state.status, FollowsStatus.failed);
    repository
      ..error = null
      ..follows = [follow(1)];
    await cubit.load();
    repository.error = StateError('offline');
    await cubit.load();
    expect(cubit.state.status, FollowsStatus.ready);
    expect(cubit.state.follows, hasLength(1));
  });

  test('an answer for who has left is not shown to who comes next', () async {
    repository.follows = [follow(1)];
    final late = cubit.load();
    cubit.clear();
    await late;
    expect(cubit.state.follows, isEmpty);
    expect(cubit.state.status, FollowsStatus.loading);
  });

  test('reached: at the target or under it, never without one', () {
    expect(follow(1, targetCents: 7000, lowestCents: 7000).reached, isTrue);
    expect(follow(1, targetCents: 7000, lowestCents: 7001).reached, isFalse);
    expect(follow(1, targetCents: 7000).reached, isFalse);
    expect(follow(1, lowestCents: 1).reached, isFalse);
  });
}
