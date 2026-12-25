import 'app_language.dart';

abstract final class Formatters {
  /// A space that never breaks a line.
  static const _space = '\u00a0';

  /// "89,90 €" or "€89.90".
  static String price(int cents, AppLanguage language) {
    final fraction = (cents % 100).toString().padLeft(2, '0');
    return switch (language) {
      .portuguese => '${_whole(cents, language)},$fraction$_space€',
      .english => '€${_whole(cents, language)}.$fraction',
    };
  }

  /// "90 €" or "€90", for a scale.
  static String euros(int cents, AppLanguage language) => switch (language) {
    .portuguese => '${_whole(cents, language)}$_space€',
    .english => '€${_whole(cents, language)}',
  };

  /// As someone would type it: "74,99".
  static String typed(int cents, AppLanguage language) =>
      '${cents ~/ 100}${language == .portuguese ? ',' : '.'}'
      '${(cents % 100).toString().padLeft(2, '0')}';

  static String _whole(int cents, AppLanguage language) =>
      (cents ~/ 100).toString().replaceAllMapped(
        RegExp(r'(\d)(?=(?:\d{3})+$)'),
        (digit) => '${digit[1]}${language == .portuguese ? _space : ','}',
      );

  /// Cents, from what someone typed: "74,99", "74.99" or "70 €". Null when it
  /// is not a price above zero.
  static int? parsePrice(String text) {
    final match = RegExp(r'^(\d{1,4})(?:[.,](\d{1,2}))?$')
        .firstMatch(text.replaceAll(RegExp(r'[\s€]'), ''));
    if (match == null) return null;
    final cents =
        int.parse(match[1]!) * 100 +
        int.parse((match[2] ?? '').padRight(2, '0'));
    return cents == 0 ? null : cents;
  }

  /// "25/12/2026", local time.
  static String date(DateTime value) => day(value.toLocal());

  /// "25/12/2026", the day [value] itself says.
  static String day(DateTime value) {
    String two(int number) => number.toString().padLeft(2, '0');
    return '${two(value.day)}/${two(value.month)}/${value.year}';
  }
}
