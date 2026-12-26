import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../features/alerts/presentation/alerts_page.dart';
import '../features/auth/domain/auth_repository.dart';
import '../features/auth/presentation/login_page.dart';
import '../features/follows/presentation/following_page.dart';
import '../features/perfume/domain/perfume_repository.dart';
import '../features/perfume/presentation/perfume_cubit.dart';
import '../features/perfume/presentation/perfume_page.dart';
import '../features/search/domain/search_repository.dart';
import '../features/search/presentation/home_page.dart';
import '../features/search/presentation/search_cubit.dart';
import 'app_nav.dart';

/// Where a visitor may be led once signed in.
final _pages = RegExp(r'^/((following|alerts)(/perfume/\d+)?|perfume/\d+)$');

/// Nothing is shown without an account: [session] says whether there is one.
GoRouter createRouter({
  required ValueListenable<bool> session,
  required AuthRepository auth,
  required SearchRepository search,
  required PerfumeRepository perfumes,
  String initialLocation = '/',
}) {
  // Under the page it was opened from, which stays as it was for the way back.
  GoRoute perfume(AppPlace under) => GoRoute(
    path: 'perfume/:id',
    builder: (_, state) {
      final id = int.tryParse(state.pathParameters['id']!);
      return BlocProvider(
        key: ValueKey(id),
        create: (_) => PerfumeCubit(perfumes, id)..load(),
        child: PerfumePage(under: under),
      );
    },
  );
  return GoRouter(
    initialLocation: initialLocation,
    refreshListenable: session,
    // An address that leads nowhere.
    onException: (_, _, router) => router.go('/'),
    redirect: (_, state) {
      final path = state.uri.path;
      if (!session.value) {
        if (path == '/login') return null;
        // Where to go once signed in.
        return Uri(
          path: '/login',
          queryParameters: path == '/' ? null : {'from': path},
        ).toString();
      }
      if (path != '/login') return null;
      final from = state.uri.queryParameters['from'] ?? '/';
      return _pages.hasMatch(from) ? from : '/';
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (_, _) => LoginPage(auth: auth),
      ),
      GoRoute(
        path: '/',
        builder: (_, _) => BlocProvider(
          create: (_) => SearchCubit(search),
          child: HomePage(auth: auth),
        ),
        // The bar at the bottom changes the place at once, without a slide.
        routes: [
          perfume(.home),
          GoRoute(
            path: 'following',
            pageBuilder: (_, state) => NoTransitionPage(
              key: state.pageKey,
              child: const FollowingPage(),
            ),
            routes: [perfume(.following)],
          ),
          GoRoute(
            path: 'alerts',
            pageBuilder: (_, state) =>
                NoTransitionPage(key: state.pageKey, child: const AlertsPage()),
            routes: [perfume(.alerts)],
          ),
        ],
      ),
    ],
  );
}
