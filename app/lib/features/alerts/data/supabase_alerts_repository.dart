import 'package:clock/clock.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../perfume/domain/offer.dart';
import '../../perfume/domain/scent_family.dart';
import '../domain/alerts_repository.dart';
import '../domain/device_push.dart';

class const SupabaseAlertsRepository(final SupabaseClient _client)
    implements AlertsRepository {
  static const _columns =
      'id, perfume_id, brand, name, gender, concentration, shop_name, '
      'offer_type, size_ml, total_cents, pre_order, '
      'created_at, read_at, family';

  @override
  Future<List<PriceAlert>> load() async {
    final rows = await _client
        .from('my_alerts')
        .select(_columns)
        .order('created_at', ascending: false)
        .order('id', ascending: false)
        .limit(100);
    return [
      for (final row in rows)
        PriceAlert(
          id: row['id'] as int,
          perfumeId: row['perfume_id'] as int,
          brand: row['brand'] as String?,
          name: row['name'] as String,
          concentration: row['concentration'] as String,
          gender: row['gender'] as String,
          family: ScentFamily.fromScento(row['family'] as String?),
          shopName: row['shop_name'] as String,
          type: OfferType.fromCode(row['offer_type'] as String),
          sizeMl: row['size_ml'] as int?,
          priceCents: row['total_cents'] as int,
          preOrder: row['pre_order'] as bool,
          createdAt: DateTime.parse(row['created_at'] as String),
          read: row['read_at'] != null,
        ),
    ];
  }

  @override
  Future<void> markRead(List<int> ids) => _client
      .from('alerts')
      .update({'read_at': clock.now().toUtc().toIso8601String()})
      .inFilter('id', ids);

  @override
  Future<String> pushKey() => _client.rpc<String>('push_key');

  @override
  Future<void> saveDevice(PushDevice device, String language) =>
      _client.rpc<void>(
        'save_push_device',
        params: {
          'endpoint': device.endpoint,
          'p256dh': device.p256dh,
          'auth': device.auth,
          'language': language,
          'app': device.app,
        },
      );

  @override
  Future<bool> testDevice(String endpoint) async {
    try {
      await _client.functions.invoke('push', body: {'test': endpoint});
      return true;
    } on FunctionException catch (error) {
      if (error.status == 404) return false;
      rethrow;
    }
  }

  @override
  Future<void> removeDevice(String endpoint) =>
      _client.from('push_devices').delete().eq('endpoint', endpoint);
}
