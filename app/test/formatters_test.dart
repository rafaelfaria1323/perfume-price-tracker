import 'package:flutter_test/flutter_test.dart';
import 'package:perfume_price_tracker/core/app_language.dart';
import 'package:perfume_price_tracker/core/formatters.dart';

void main() {
  // The spaces are no-break ones: a price never splits over two lines.
  test('prices are written the way each language writes them', () {
    expect(Formatters.price(8990, .portuguese), '89,90\u00a0€');
    expect(Formatters.price(8990, .english), '€89.90');
    expect(Formatters.price(5, .portuguese), '0,05\u00a0€');
    expect(Formatters.price(125000, .portuguese), '1\u00a0250,00\u00a0€');
    expect(Formatters.price(125000, .english), '€1,250.00');
  });

  test('a date is day, month and year', () {
    expect(Formatters.date(DateTime(2027, 3, 1)), '01/03/2027');
  });

  test('an unknown language is Portuguese', () {
    expect(AppLanguage.fromCode('en'), AppLanguage.english);
    expect(AppLanguage.fromCode('fr'), AppLanguage.portuguese);
    expect(AppLanguage.fromCode(null), AppLanguage.portuguese);
  });
}
