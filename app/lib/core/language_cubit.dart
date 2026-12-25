import 'package:bloc/bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app_language.dart';

/// The chosen language, kept on this device.
class LanguageCubit extends Cubit<AppLanguage> {
  LanguageCubit(this._preferences)
    : super(AppLanguage.fromCode(_preferences.getString(_key)));

  static const _key = 'language';

  final SharedPreferences _preferences;

  Future<void> choose(AppLanguage language) async {
    emit(language);
    await _preferences.setString(_key, language.code);
  }
}
