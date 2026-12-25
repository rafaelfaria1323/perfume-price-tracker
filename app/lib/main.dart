import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app.dart';
import 'core/language_cubit.dart';
import 'core/strings.dart';
import 'core/theme.dart';
import 'core/widgets.dart';
import 'features/alerts/data/browser_push.dart';
import 'features/alerts/data/supabase_alerts_repository.dart';
import 'features/auth/data/supabase_auth_repository.dart';
import 'features/follows/data/supabase_follows_repository.dart';
import 'features/perfume/data/supabase_perfume_repository.dart';
import 'features/search/data/supabase_search_repository.dart';

/// Given at build time (app/env/web.json). The key is public: every visitor's
/// browser sends it; what an account may do is decided in the database.
const _url = String.fromEnvironment('SUPABASE_URL');
const _publishableKey = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    final preferences = await SharedPreferences.getInstance();
    await Supabase.initialize(url: _url, publishableKey: _publishableKey);
    final client = Supabase.instance.client;
    runApp(
      App(
        auth: SupabaseAuthRepository(client),
        search: SupabaseSearchRepository(client),
        perfumes: SupabasePerfumeRepository(client),
        follows: SupabaseFollowsRepository(client),
        alerts: SupabaseAlertsRepository(client),
        push: const BrowserPush(),
        language: LanguageCubit(preferences),
      ),
    );
  } on Object catch (error) {
    debugPrint('$error');
    runApp(const _StartFailed());
  }
}

/// Better than an empty page.
class const _StartFailed() extends StatelessWidget {
  @override
  Widget build(BuildContext context) => MaterialApp(
    // Not the app's own: tool/app_smoke.sh tells them apart by it.
    title: 'Perfumes',
    locale: appLocales.first,
    supportedLocales: appLocales,
    localizationsDelegates: appLocalizationsDelegates,
    theme: AppTheme.light,
    home: Builder(
      builder: (context) =>
          Scaffold(body: PageMessage(text: context.strings.startFailed)),
    ),
  );
}
