import 'app_language.dart';

abstract final class Formatters {
  /// A space that never breaks a line.
  static const _space = '\u00a0';

  /// "89,90 €" or "€89.90".
  static String price(int cents, AppLanguage language) {
    final fraction = (cents % 100).toString().padLeft(2, '0');
    final euros = (cents ~/ 100).toString().replaceAllMapped(
      RegExp(r'(\d)(?=(?:\d{3})+$)'),
      (digit) => '${digit[1]}${language == .portuguese ? _space : ','}',
    );
    return switch (language) {
      .portuguese => '$euros,$fraction$_space€',
      .english => '€$euros.$fraction',
    };
  }

  /// "25/12/2026", local time.
  static String date(DateTime value) {
    final local = value.toLocal();
    String two(int number) => number.toString().padLeft(2, '0');
    return '${two(local.day)}/${two(local.month)}/${local.year}';
  }
}
