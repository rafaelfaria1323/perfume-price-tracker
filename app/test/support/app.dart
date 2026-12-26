import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:perfume_price_tracker/app.dart';
import 'package:perfume_price_tracker/core/language_cubit.dart';
import 'package:perfume_price_tracker/features/auth/domain/auth_repository.dart';
import 'package:perfume_price_tracker/features/search/domain/search_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fixtures.dart';

class FakeAuth({@override var bool signedIn = true}) implements AuthRepository {
  final _changes = StreamController<bool>.broadcast();
  Object? error;

  @override
  Stream<bool> get changes => _changes.stream;

  @override
  Future<void> signIn(String email, String password) async {
    if (error case final error?) return await Future.error(error);
    _changes.add(signedIn = true);
  }

  @override
  Future<void> signOut() async => _changes.add(signedIn = false);
}

class FakeSearch implements SearchRepository {
  List<PerfumeSummary> results = const [];
  Object? error;

  @override
  Future<List<PerfumeSummary>> search(String query) async {
    if (error case final error?) return await Future.error(error);
    return results;
  }
}

/// The whole app on a small phone, with large text when asked.
extension PumpApp on WidgetTester {
  Future<void> pumpApp({
    FakeAuth? auth,
    FakeSearch? search,
    FakePerfumes? perfumes,
    FakeFollows? follows,
    FakeAlerts? alerts,
    FakePush? push,
    String at = '/',
    double textScale = 1,
    Size size = const Size(320, 640),
    String language = 'pt',
    double pixelRatio = 1,
  }) async {
    view
      ..devicePixelRatio = pixelRatio
      ..physicalSize = size * pixelRatio;
    platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(view.reset);
    addTearDown(platformDispatcher.clearAllTestValues);
    SharedPreferences.setMockInitialValues({'language': language});
    await pumpWidget(
      App(
        key: UniqueKey(),
        auth: auth ?? FakeAuth(),
        search: search ?? FakeSearch(),
        perfumes: perfumes ?? FakePerfumes(),
        follows: follows ?? FakeFollows(),
        alerts: alerts ?? FakeAlerts(),
        push: push ?? FakePush(),
        language: LanguageCubit(await SharedPreferences.getInstance()),
        initialLocation: at,
      ),
    );
    // Not pumpAndSettle: a progress bar never settles.
    await pump();
    await pump(const Duration(milliseconds: 500));
  }

  /// Types a search and waits for its answer.
  Future<void> searchFor(String text) async {
    await enterText(find.byType(TextField), text);
    await pump(const Duration(milliseconds: 300));
    await pump();
  }

  /// The bar at the bottom.
  Finder inNav(String place) => find.descendant(
    of: find.byType(NavigationBar),
    matching: find.text(place),
  );

  /// A tap, what it changes, and the page that change opens.
  Future<void> settle() async {
    await pump();
    await pump();
    await pump(const Duration(milliseconds: 500));
  }
}
