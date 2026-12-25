import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart';
import 'package:http/testing.dart';
import 'package:perfume_price_tracker/features/auth/data/supabase_auth_repository.dart';
import 'package:perfume_price_tracker/features/auth/domain/auth_repository.dart';
import 'package:perfume_price_tracker/features/perfume/data/supabase_perfume_repository.dart';
import 'package:perfume_price_tracker/features/perfume/domain/offer.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume_repository.dart';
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
          'lowest_delivery_known': false,
          'lowest_checked_at': '2026-06-01T10:00:00+00:00',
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
          'lowest_delivery_known': null,
          'lowest_checked_at': null,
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
        deliveryKnown: false,
        checkedAt: DateTime.utc(2026, 6, 1, 10),
      ),
    );
    expect(found.last.lowest, isNull);
    expect(found.last.brand, isNull);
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
          'delivery_cents': 0,
          'contents': null,
          'in_stock': true,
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
    expect(details.offers.single.type, OfferType.bottle);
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
