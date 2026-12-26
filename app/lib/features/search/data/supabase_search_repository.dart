import 'package:supabase_flutter/supabase_flutter.dart';

import '../../perfume/domain/offer.dart';
import '../../perfume/domain/scent_family.dart';
import '../domain/search_repository.dart';

class const SupabaseSearchRepository(final SupabaseClient _client)
    implements SearchRepository {
  @override
  Future<List<PerfumeSummary>> search(String query) async {
    final rows = await _client.rpc<List<dynamic>>(
      'search_perfumes',
      params: {'q': query},
    );
    return [
      for (final row in rows.cast<Map<String, dynamic>>())
        PerfumeSummary(
          id: row['id'] as int,
          brand: row['brand'] as String?,
          name: row['name'] as String,
          concentration: row['concentration'] as String,
          gender: row['gender'] as String,
          family: ScentFamily.fromScento(row['family'] as String?),
          lowest: switch (row['lowest_cents']) {
            final int cents => LowestOffer(
              cents: cents,
              type: OfferType.fromCode(row['lowest_type'] as String),
              sizeMl: row['lowest_size_ml'] as int?,
              preOrder: row['lowest_pre_order'] as bool,
              checkedAt: DateTime.parse(row['lowest_checked_at'] as String),
            ),
            _ => null,
          },
        ),
    ];
  }
}
