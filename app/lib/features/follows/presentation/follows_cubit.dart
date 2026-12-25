import 'package:bloc/bloc.dart';
import 'package:equatable/equatable.dart';

import '../domain/follow.dart';
import '../domain/follows_repository.dart';

enum FollowsStatus { loading, ready, failed }

class const FollowsState({
  final FollowsStatus status = .loading,
  final List<Follow> follows = const [],
}) extends Equatable {
  Follow? of(int perfumeId) {
    for (final follow in follows) {
      if (follow.perfumeId == perfumeId) return follow;
    }
    return null;
  }

  @override
  List<Object?> get props => [status, follows];
}

/// The perfumes the account follows, for every page.
class FollowsCubit extends Cubit<FollowsState> {
  FollowsCubit(this._repository) : super(const FollowsState());

  final FollowsRepository _repository;

  /// Goes up when what is being read is no longer wanted.
  int _reading = 0;

  /// An earlier list stays until there is a new one.
  Future<void> load() async {
    final reading = ++_reading;
    if (state.status == .failed) emit(const FollowsState());
    FollowsState read;
    try {
      read = FollowsState(status: .ready, follows: await _repository.load());
    } on Object {
      if (state.status == .ready) return;
      read = const FollowsState(status: .failed);
    }
    if (isClosed || reading != _reading) return;
    emit(read);
  }

  /// Whether it was saved.
  Future<bool> save(int perfumeId, FollowChoice choice) =>
      _change(() => _repository.save(perfumeId, choice));

  /// Whether it was removed.
  Future<bool> remove(int perfumeId) =>
      _change(() => _repository.remove(perfumeId));

  /// Signed out.
  void clear() {
    _reading++;
    emit(const FollowsState());
  }

  Future<bool> _change(Future<void> Function() change) async {
    try {
      await change();
    } on Object {
      return false;
    }
    if (!isClosed) await load();
    return true;
  }
}
