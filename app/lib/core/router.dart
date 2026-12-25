import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../features/auth/domain/auth_repository.dart';
import '../features/auth/presentation/login_page.dart';
import '../features/perfume/domain/perfume_repository.dart';
import '../features/perfume/presentation/perfume_cubit.dart';
import '../features/perfume/presentation/perfume_page.dart';
import '../features/search/domain/search_repository.dart';
import '../features/search/presentation/search_cubit.dart';
import '../features/search/presentation/search_page.dart';

/// Nothing is shown without an account: [session] says whether there is one.
GoRouter createRouter({
  required ValueListenable<bool> session,
  required AuthRepository auth,
  required SearchRepository search,
  required PerfumeRepository perfumes,
  String initialLocation = '/',
}) => GoRouter(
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
    return from.startsWith('/perfume/') ? from : '/';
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
        child: SearchPage(auth: auth),
      ),
      routes: [
        // Under the search, which stays as it was for the way back.
        GoRoute(
          path: 'perfume/:id',
          builder: (_, state) {
            final id = int.tryParse(state.pathParameters['id']!);
            return BlocProvider(
              key: ValueKey(id),
              create: (_) => PerfumeCubit(perfumes, id)..load(),
              child: const PerfumePage(),
            );
          },
        ),
      ],
    ),
  ],
);
