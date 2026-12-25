import 'package:supabase_flutter/supabase_flutter.dart';

import '../domain/offer.dart';
import '../domain/perfume.dart';
import '../domain/perfume_repository.dart';
import '../domain/price_history.dart';

class const SupabasePerfumeRepository(final SupabaseClient _client)
    implements PerfumeRepository {
  @override
  Future<PerfumeDetails?> load(int id) async {
    final (perfume, offers, lowest) = await (
      _client
          .from('perfumes')
          .select(Perfume.columns)
          .eq('id', id)
          .maybeSingle(),
      _client.from('perfume_offers').select(Offer.columns).eq('perfume_id', id),
      _client.rpc<List<dynamic>>('perfume_lowest', params: {'perfume': id}),
    ).wait;
    if (perfume == null) return null;
    return PerfumeDetails(
      perfume: Perfume.fromJson(perfume),
      offers: offers.map(Offer.fromJson).toList(),
      lowest: lowest
          .cast<Map<String, dynamic>>()
          .map(LowestPrice.fromJson)
          .toList(),
    );
  }

  @override
  Future<List<PricePoint>> history(int id, int sizeMl) async {
    final days = await _client.rpc<List<dynamic>>(
      'price_history',
      params: {'perfume': id, 'size': sizeMl},
    );
    return days.cast<Map<String, dynamic>>().map(PricePoint.fromJson).toList();
  }

  @override
  Future<Refresh> refresh(int id) async {
    final response = await _client.functions.invoke(
      'refresh',
      body: {'perfume': id},
    );
    final answer = response.data as Map<String, dynamic>;
    final shops = (answer['shops'] as List<dynamic>)
        .cast<Map<String, dynamic>>();
    return Refresh(
      perfume: answer['perfume'] as int,
      shops: {
        for (final shop in shops)
          shop['shop'] as String:
              ShopStatus.values.asNameMap()[shop['status']] ?? .failed,
      },
    );
  }
}
