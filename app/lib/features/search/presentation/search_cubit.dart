import 'dart:async';

import 'package:bloc/bloc.dart';
import 'package:equatable/equatable.dart';

import '../domain/search_repository.dart';

enum SearchStatus { idle, loading, loaded, failed }

class const SearchState({
  final SearchStatus status = .idle,
  final String query = '',
  final List<PerfumeSummary> results = const [],
}) extends Equatable {
  @override
  List<Object?> get props => [status, query, results];
}

/// Searches while the user types.
class SearchCubit extends Cubit<SearchState> {
  SearchCubit(this._repository) : super(const SearchState());

  static const _pause = Duration(milliseconds: 300);
  static const _shortest = 2;

  final SearchRepository _repository;
  Timer? _timer;

  void queryChanged(String text) {
    final query = text.trim();
    if (query == state.query) return;
    _timer?.cancel();
    if (query.length < _shortest) {
      emit(const SearchState());
      return;
    }
    // The earlier results stay until the new ones are here.
    emit(SearchState(status: .loading, query: query, results: state.results));
    _timer = Timer(_pause, () => unawaited(_search(query)));
  }

  Future<void> retry() {
    emit(SearchState(status: .loading, query: state.query));
    return _search(state.query);
  }

  /// Back from a perfume, whose prices may be known now. Shows nothing until
  /// it has the answer; without one, the results stay.
  Future<void> searchAgain() async {
    if (state.status != .loaded) return;
    final query = state.query;
    try {
      final results = await _repository.search(query);
      if (isClosed || state.query != query) return;
      emit(SearchState(status: .loaded, query: query, results: results));
    } on Object {
      // They were good enough a moment ago.
    }
  }

  Future<void> _search(String query) async {
    SearchState answer;
    try {
      answer = SearchState(
        status: .loaded,
        query: query,
        results: await _repository.search(query),
      );
    } on Object {
      answer = SearchState(status: .failed, query: query);
    }
    // Something else was typed meanwhile.
    if (isClosed || state.query != query) return;
    emit(answer);
  }

  @override
  Future<void> close() {
    _timer?.cancel();
    return super.close();
  }
}
