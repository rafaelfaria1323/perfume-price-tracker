import 'package:material_ui/material_ui.dart';

import '../l10n/generated/app_localizations.dart';
import 'app_language.dart';

export '../l10n/generated/app_localizations.dart';

const appLocales = [Locale('pt', 'PT'), Locale('en', 'GB')];

/// Our own texts, then those of `material_ui`'s widgets (the generated list
/// names the SDK's older ones, which these widgets do not read).
const appLocalizationsDelegates = <LocalizationsDelegate<Object?>>[
  AppLocalizations.delegate,
  ...GlobalMaterialLocalizations.delegates,
];

extension StringsContext on BuildContext {
  AppLocalizations get strings => AppLocalizations.of(this);

  AppLanguage get language =>
      AppLanguage.fromCode(Localizations.localeOf(this).languageCode);
}
