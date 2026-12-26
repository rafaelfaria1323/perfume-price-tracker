import 'package:supabase_flutter/supabase_flutter.dart';

import '../../perfume/domain/offer.dart';
import '../../perfume/domain/scent_family.dart';
import '../../search/domain/search_repository.dart';
import '../domain/follow.dart';
import '../domain/follows_repository.dart';

class const SupabaseFollowsRepository(final SupabaseClient _client)
    implements FollowsRepository {
  static const _columns =
      'perfume_id, brand, name, gender, concentration, size_ml, target_cents, '
      'types, lowest_cents, lowest_type, lowest_size_ml, '
      'lowest_pre_order, lowest_checked_at, lowest_shop_name, family';

  @override
  Future<List<Follow>> load() async {
    final rows = await _client
        .from('my_follows')
        .select(_columns)
        .order('created_at', ascending: false);
    return [
      for (final row in rows)
        Follow(
          perfumeId: row['perfume_id'] as int,
          brand: row['brand'] as String?,
          name: row['name'] as String,
          concentration: row['concentration'] as String,
          gender: row['gender'] as String,
          family: ScentFamily.fromScento(row['family'] as String?),
          choice: FollowChoice(
            sizeMl: row['size_ml'] as int?,
            targetCents: row['target_cents'] as int?,
            types: {
              for (final code in row['types'] as List<dynamic>)
                OfferType.fromCode(code as String),
            },
          ),
          lowest: switch (row['lowest_cents']) {
            final int cents => LowestOffer(
              cents: cents,
              type: OfferType.fromCode(row['lowest_type'] as String),
              sizeMl: row['lowest_size_ml'] as int?,
              preOrder: row['lowest_pre_order'] as bool,
              shopName: row['lowest_shop_name'] as String,
              checkedAt: DateTime.parse(row['lowest_checked_at'] as String),
            ),
            _ => null,
          },
        ),
    ];
  }

  // Whose it is, the database fills in.
  @override
  Future<void> save(int perfumeId, FollowChoice choice) =>
      _client.from('follows').upsert({
        'perfume_id': perfumeId,
        'size_ml': choice.sizeMl,
        'target_cents': choice.targetCents,
        'types': [for (final type in choice.types) type.code],
      }, onConflict: 'user_id,perfume_id');

  @override
  Future<void> remove(int perfumeId) =>
      _client.from('follows').delete().eq('perfume_id', perfumeId);
}
