import 'dart:async';

import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:perfume_price_tracker/features/search/domain/search_repository.dart';
import 'package:perfume_price_tracker/features/search/presentation/search_cubit.dart';

/// Answers when the test says so.
class _Repository implements SearchRepository {
  final asked = <String>[];
  final answers = <Completer<List<PerfumeSummary>>>[];

  @override
  Future<List<PerfumeSummary>> search(String query) {
    asked.add(query);
    answers.add(Completer());
    return answers.last.future;
  }
}

PerfumeSummary _perfume(String name) =>
    PerfumeSummary(id: 1, name: name, concentration: 'parfum');

void main() {
  late _Repository repository;
  late SearchCubit cubit;
  setUp(() {
    repository = _Repository();
    cubit = SearchCubit(repository);
  });

  test('waits 300 ms after the last letter', () {
    fakeAsync((time) {
      cubit.queryChanged('sau');
      time.elapse(const Duration(milliseconds: 200));
      cubit.queryChanged('sauvage');
      time.elapse(const Duration(milliseconds: 299));
      expect(repository.asked, isEmpty);
      time.elapse(const Duration(milliseconds: 1));
      expect(repository.asked, ['sauvage']);
      expect(cubit.state.status, SearchStatus.loading);
    });
  });

  test('searches from two letters; fewer clear the results', () {
    fakeAsync((time) {
      cubit.queryChanged(' s ');
      time.elapse(const Duration(seconds: 1));
      expect(repository.asked, isEmpty);
      cubit.queryChanged('si');
      time.elapse(const Duration(seconds: 1));
      repository.answers.single.complete([_perfume('Si')]);
      time.flushMicrotasks();
      expect(cubit.state.results.single.name, 'Si');
      cubit.queryChanged('s');
      expect(cubit.state, const SearchState());
    });
  });

  test('the same words again are not searched again', () {
    fakeAsync((time) {
      cubit.queryChanged('si');
      time.elapse(const Duration(seconds: 1));
      cubit.queryChanged('si ');
      time.elapse(const Duration(seconds: 1));
      expect(repository.asked, ['si']);
    });
  });

  test('an answer to an older search is ignored', () {
    fakeAsync((time) {
      cubit.queryChanged('dior');
      time.elapse(const Duration(seconds: 1));
      cubit.queryChanged('dior homme');
      time.elapse(const Duration(seconds: 1));
      repository.answers[1].complete([_perfume('Homme')]);
      time.flushMicrotasks();
      repository.answers[0].complete([_perfume('Sauvage')]);
      time.flushMicrotasks();
      expect(cubit.state.status, SearchStatus.loaded);
      expect(cubit.state.results.single.name, 'Homme');
    });
  });

  test('an answer that comes after the text was cleared is ignored', () {
    fakeAsync((time) {
      cubit.queryChanged('dior');
      time.elapse(const Duration(seconds: 1));
      cubit.queryChanged('');
      repository.answers.single.complete([_perfume('Sauvage')]);
      time.flushMicrotasks();
      expect(cubit.state, const SearchState());
    });
  });

  test('a failure can be tried again', () {
    fakeAsync((time) {
      cubit.queryChanged('dior');
      time.elapse(const Duration(seconds: 1));
      repository.answers.single.completeError(StateError('offline'));
      time.flushMicrotasks();
      expect(cubit.state.status, SearchStatus.failed);
      unawaited(cubit.retry());
      expect(repository.asked, ['dior', 'dior']);
      repository.answers.last.complete([]);
      time.flushMicrotasks();
      expect(cubit.state.status, SearchStatus.loaded);
    });
  });

  test('searched again quietly: the old results stay until then', () {
    fakeAsync((time) {
      unawaited(cubit.searchAgain());
      expect(repository.asked, isEmpty, reason: 'nothing was searched');
      cubit.queryChanged('dior');
      time.elapse(const Duration(seconds: 1));
      repository.answers.last.complete([_perfume('Sauvage')]);
      time.flushMicrotasks();

      unawaited(cubit.searchAgain());
      expect(cubit.state.status, SearchStatus.loaded);
      repository.answers.last.complete([_perfume('Homme')]);
      time.flushMicrotasks();
      expect(cubit.state.results.single.name, 'Homme');

      unawaited(cubit.searchAgain());
      repository.answers.last.completeError(StateError('offline'));
      time.flushMicrotasks();
      expect(cubit.state.results.single.name, 'Homme');
    });
  });
}
