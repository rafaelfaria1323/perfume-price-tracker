import 'follow.dart';

/// The signed-in account's own.
abstract interface class FollowsRepository {
  Future<List<Follow>> load();

  /// Follows the perfume, or changes what is wanted of it.
  Future<void> save(int perfumeId, FollowChoice choice);

  Future<void> remove(int perfumeId);
}
