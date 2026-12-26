import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart';
import 'package:http/testing.dart';
import 'package:perfume_price_tracker/features/alerts/data/supabase_alerts_repository.dart';
import 'package:perfume_price_tracker/features/auth/data/supabase_auth_repository.dart';
import 'package:perfume_price_tracker/features/auth/domain/auth_repository.dart';
import 'package:perfume_price_tracker/features/follows/data/supabase_follows_repository.dart';
import 'package:perfume_price_tracker/features/follows/domain/follow.dart';
import 'package:perfume_price_tracker/features/perfume/data/supabase_perfume_repository.dart';
import 'package:perfume_price_tracker/features/perfume/domain/offer.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume_repository.dart';
import 'package:perfume_price_tracker/features/perfume/domain/price_history.dart';
import 'package:perfume_price_tracker/features/perfume/domain/scent_family.dart';
import 'package:perfume_price_tracker/features/search/data/supabase_search_repository.dart';
import 'package:perfume_price_tracker/features/search/domain/search_repository.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Answers by the last part of the address; keeps what was asked.
SupabaseClient _client(Map<String, Object?> answers, List<Request> asked) =>
    SupabaseClient(
      'https://project.example',
      'publishable',
      authOptions: const AuthClientOptions(autoRefreshToken: false),
      httpClient: MockClient((request) async {
        asked.add(request);
        return Response(
          jsonEncode(answers[request.url.pathSegments.last]),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'},
          request: request,
        );
      }),
    );

void main() {
  test('a search says what its lowest price is for', () async {
    final asked = <Request>[];
    final client = _client({
      'search_perfumes': [
        {
          'id': 1,
          'brand': 'Lancôme',
          'name': 'Idôle',
          'gender': 'w',
          'concentration': 'eau de parfum',
          'lowest_cents': 4990,
          'lowest_type': 'gift_set',
          'lowest_size_ml': null,
          'lowest_pre_order': true,
          'lowest_checked_at': '2026-06-01T10:00:00+00:00',
          'family': 'White Bloom',
        },
        {
          'id': 2,
          'brand': null,
          'name': 'Lancome Idole',
          'gender': '',
          'concentration': 'parfum',
          'lowest_cents': null,
          'lowest_type': null,
          'lowest_size_ml': null,
          'lowest_pre_order': null,
          'lowest_checked_at': null,
          'family': 'A new word',
        },
      ],
    }, asked);
    final found = await SupabaseSearchRepository(client).search('idôle');
    expect(jsonDecode(asked.single.body), {'q': 'idôle'});
    expect(
      found.first.lowest,
      LowestOffer(
        cents: 4990,
        type: .giftSet,
        sizeMl: null,
        preOrder: true,
        checkedAt: DateTime.utc(2026, 6, 1, 10),
      ),
    );
    expect(found.last.lowest, isNull);
    expect(found.last.brand, isNull);
    expect(found.first.family, ScentFamily.whiteFlowers);
    expect(found.last.family, isNull);
  });

  test('a perfume with its offers, lowest prices and notes', () async {
    final asked = <Request>[];
    final client = _client({
      'perfumes': [
        {
          'id': 1,
          'brand': 'Dior',
          'name': 'Sauvage',
          'gender': 'm',
          'concentration': 'parfum',
          'family': 'Wood & Root',
          'info': {
            'family': null,
            'top': ['Bergamot'],
            'heart': <String>[],
            'base': <String>[],
            'notes': <String>[],
            'page': 'https://www.scento.com/x',
          },
        },
      ],
      'perfume_offers': [
        {
          'offer_id': 5,
          'shop_name': 'Primor',
          'url': 'https://pt.primor.eu/x',
          'size_ml': 100,
          'offer_type': 'bottle',
          'price_cents': 9000,
          'contents': null,
          'in_stock': true,
          'pre_order': true,
          'checked_at': '2026-12-25T18:00:00+00:00',
        },
      ],
      'perfume_lowest': [
        {
          'size_ml': 100,
          'offer_type': null,
          'lowest_cents': 8000,
          'observed_at': '2026-12-20T10:00:00+00:00',
        },
      ],
    }, asked);
    final details = await SupabasePerfumeRepository(client).load(1);
    expect(details!.perfume.notes!.top, ['Bergamot']);
    expect(details.perfume.family, ScentFamily.woody);
    final perfume = asked.firstWhere(
      (request) => request.url.path.endsWith('perfumes'),
    );
    // Not a column but a function: only what is asked for by name comes.
    expect(
      perfume.url.queryParameters['select'],
      contains('family:scent_family'),
    );
    expect(details.offers.single.type, OfferType.bottle);
    expect(details.offers.single.preOrder, isTrue);
    expect(details.lowest.single.type, isNull);
    final offers = asked.firstWhere(
      (request) => request.url.path.endsWith('perfume_offers'),
    );
    expect(offers.url.queryParameters['perfume_id'], 'eq.1');
  });

  test('no such perfume', () async {
    final client = _client({
      'perfumes': <Object>[],
      'perfume_offers': <Object>[],
      'perfume_lowest': <Object>[],
    }, []);
    expect(await SupabasePerfumeRepository(client).load(9), isNull);
  });

  test('a refresh says how each shop went', () async {
    final asked = <Request>[];
    final client = _client({
      'refresh': {
        'perfume': 3,
        'shops': [
          {'shop': 'primor', 'status': 'paused'},
          {'shop': 'pc', 'status': 'a new word'},
        ],
      },
    }, asked);
    final answer = await SupabasePerfumeRepository(client).refresh(1);
    expect(jsonDecode(asked.single.body), {'perfume': 1});
    // The function checks the account with it.
    expect(asked.single.headers['apikey'], 'publishable');
    expect(answer.perfume, 3);
    expect(answer.shops, {
      'primor': ShopStatus.paused,
      'pc': ShopStatus.failed,
    });
  });

  test('the history of a size, day by day', () async {
    final asked = <Request>[];
    final client = _client({
      'price_history': [
        {'day': '2026-12-24', 'offer_type': 'gift_set', 'lowest_cents': 7000},
      ],
    }, asked);
    final points = await SupabasePerfumeRepository(client).history(1, 80);
    expect(jsonDecode(asked.single.body), {'perfume': 1, 'size': 80});
    expect(points, [
      PricePoint(day: DateTime.utc(2026, 12, 24), type: .giftSet, cents: 7000),
    ]);
  });

  test('what is followed, saved and removed', () async {
    final asked = <Request>[];
    final client = _client({
      'my_follows': [
        {
          'perfume_id': 1,
          'brand': 'Dior',
          'name': 'Sauvage',
          'gender': 'm',
          'concentration': 'parfum',
          'size_ml': 100,
          'target_cents': 7000,
          'types': ['tester', 'gift_set'],
          'lowest_cents': null,
          'lowest_type': null,
          'lowest_size_ml': null,
          'lowest_pre_order': null,
          'lowest_checked_at': null,
          'lowest_shop_name': null,
          'family': 'Sunlit Citrus',
        },
      ],
      'follows': null,
    }, asked);
    final repository = SupabaseFollowsRepository(client);
    final follow = (await repository.load()).single;
    expect(
      follow.choice,
      const FollowChoice(
        sizeMl: 100,
        targetCents: 7000,
        types: {.tester, .giftSet},
      ),
    );
    expect(follow.lowest, isNull);
    expect(follow.family, ScentFamily.citrus);
    await repository.save(1, follow.choice);
    // The follow of the same perfume is changed, not made twice.
    expect(asked.last.url.queryParameters['on_conflict'], 'user_id,perfume_id');
    expect(jsonDecode(asked.last.body), {
      'perfume_id': 1,
      'size_ml': 100,
      'target_cents': 7000,
      'types': ['tester', 'gift_set'],
    });
    await repository.remove(1);
    expect(asked.last.method, 'DELETE');
    expect(asked.last.url.queryParameters['perfume_id'], 'eq.1');
  });

  test('alerts, and the device they go to', () async {
    final asked = <Request>[];
    final client = _client({
      'my_alerts': [
        {
          'id': 4,
          'perfume_id': 1,
          'brand': null,
          'name': 'Sauvage',
          'gender': 'm',
          'concentration': 'eau de toilette',
          'shop_name': 'Primor',
          'offer_type': 'refill',
          'size_ml': null,
          'total_cents': 6500,
          'pre_order': true,
          'created_at': '2026-12-25T08:05:00+00:00',
          'read_at': null,
          'family': 'Oud Court',
        },
      ],
      'alerts': null,
      'push_key': 'BPublic',
      'save_push_device': null,
      'push_devices': null,
      'push': {'sent': true},
    }, asked);
    final repository = SupabaseAlertsRepository(client);
    final alert = (await repository.load()).single;
    expect(alert.type, OfferType.refill);
    expect(alert.concentration, 'eau de toilette');
    expect(alert.read, isFalse);
    expect(alert.family, ScentFamily.oud);
    expect(alert.preOrder, isTrue);
    expect(alert.createdAt, DateTime.utc(2026, 12, 25, 8, 5));
    await repository.markRead([4]);
    expect(asked.last.method, 'PATCH');
    expect(asked.last.url.queryParameters['id'], contains('4'));
    expect(jsonDecode(asked.last.body), {'read_at': isA<String>()});
    expect(await repository.pushKey(), 'BPublic');
    await repository.saveDevice((
      endpoint: 'https://push.example/1',
      p256dh: 'p',
      auth: 'a',
      app: 'https://app.example',
    ), 'en');
    expect(jsonDecode(asked.last.body), {
      'endpoint': 'https://push.example/1',
      'p256dh': 'p',
      'auth': 'a',
      'language': 'en',
      'app': 'https://app.example',
    });
    expect(await repository.testDevice('https://push.example/1'), isTrue);
    expect(jsonDecode(asked.last.body), {'test': 'https://push.example/1'});
    await repository.removeDevice('https://push.example/1');
    expect(
      asked.last.url.queryParameters['endpoint'],
      'eq.https://push.example/1',
    );
  });

  test('a test for a device that is gone, and one that failed', () async {
    Future<bool> tested(int status) => SupabaseAlertsRepository(
      SupabaseClient(
        'https://project.example',
        'publishable',
        authOptions: const AuthClientOptions(autoRefreshToken: false),
        httpClient: MockClient(
          (request) async => Response(
            '{"error": "x"}',
            status,
            headers: {'content-type': 'application/json'},
            request: request,
          ),
        ),
      ),
    ).testDevice('https://push.example/1');
    expect(await tested(404), isFalse);
    for (final status in [401, 500, 502]) {
      await expectLater(tested(status), throwsA(isA<FunctionException>()));
    }
  });

  test('signing in: a wrong password, a refusal, no connection', () async {
    Future<Object?> problem(Future<Response> Function(Request) answer) async {
      final client = SupabaseClient(
        'https://project.example',
        'publishable',
        authOptions: const AuthClientOptions(autoRefreshToken: false),
        httpClient: MockClient(answer),
      );
      try {
        await SupabaseAuthRepository(client).signIn('a@example.com', 'x');
        return null;
      } on Object catch (error) {
        return error;
      }
    }

    Future<Response> refuse(int status, String code) async => Response(
      jsonEncode({'code': status, 'error_code': code, 'msg': code}),
      status,
      headers: {'content-type': 'application/json'},
    );
    expect(
      await problem((_) => refuse(400, 'invalid_credentials')),
      isA<SignInRefused>(),
    );
    expect(
      await problem((_) => refuse(429, 'over_request_rate_limit')),
      isA<SignInBlocked>(),
    );
    expect(
      await problem((_) => throw ClientException('offline')),
      allOf(isNotNull, isNot(isA<SignInBlocked>())),
    );
  });
}
