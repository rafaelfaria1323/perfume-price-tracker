import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'core/app_language.dart';
import 'core/language_cubit.dart';
import 'core/router.dart';
import 'core/strings.dart';
import 'core/theme.dart';
import 'features/auth/domain/auth_repository.dart';
import 'features/perfume/domain/perfume_repository.dart';
import 'features/search/domain/search_repository.dart';

/// The app over what it needs, so that tests can give it something else.
class const App({
  super.key,
  required final AuthRepository auth,
  required final SearchRepository search,
  required final PerfumeRepository perfumes,
  required final LanguageCubit language,
  final String initialLocation = '/',
}) extends StatefulWidget {
  @override
  State<App> createState() => _AppState();
}

class _AppState extends State<App> {
  final _session = ValueNotifier(false);
  late final StreamSubscription<bool> _changes;
  late final GoRouter _router;

  @override
  void initState() {
    super.initState();
    _session.value = widget.auth.signedIn;
    _changes = widget.auth.changes.listen(
      (signedIn) => _session.value = signedIn,
      // A session that could not be renewed: the next request says so.
      onError: (Object _) {},
    );
    _router = createRouter(
      session: _session,
      auth: widget.auth,
      search: widget.search,
      perfumes: widget.perfumes,
      initialLocation: widget.initialLocation,
    );
  }

  @override
  void dispose() {
    unawaited(_changes.cancel());
    _router.dispose();
    _session.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => BlocProvider.value(
    value: widget.language,
    child: BlocBuilder<LanguageCubit, AppLanguage>(
      builder: (context, language) => MaterialApp.router(
        onGenerateTitle: (context) => context.strings.appName,
        locale: switch (language) {
          .portuguese => const Locale('pt', 'PT'),
          .english => const Locale('en', 'GB'),
        },
        supportedLocales: appLocales,
        localizationsDelegates: appLocalizationsDelegates,
        theme: AppTheme.light,
        color: AppColors.juice,
        debugShowCheckedModeBanner: false,
        routerConfig: _router,
      ),
    ),
  );
}
