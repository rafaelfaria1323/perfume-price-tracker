import 'package:flutter_test/flutter_test.dart';
import 'package:perfume_price_tracker/features/perfume/domain/scent_family.dart';
import 'package:perfume_price_tracker/features/perfume/presentation/note_names.dart';
import 'package:perfume_price_tracker/features/perfume/presentation/scent_text.dart';

void main() {
  test('a family by the name it is saved with', () {
    expect(ScentFamily.fromSaved('Salt & Mineral'), ScentFamily.marine);
    expect(ScentFamily.fromSaved('Aromatic'), ScentFamily.aromatic);
    expect(ScentFamily.fromSaved('Something New'), isNull);
    expect(ScentFamily.fromSaved(null), isNull);
  });

  test('the notes in Portuguese; one without a word stays as it is', () {
    const notes = ['Pear', 'Orange blossom', 'Akigalawood'];
    expect(
      notesText(notes, .portuguese),
      'Pera, flor de laranjeira, Akigalawood',
    );
    expect(notesText(notes, .english), 'Pear, Orange blossom, Akigalawood');
    expect(notesText(const [], .portuguese), '');
  });

  test('the list of notes is asked in small letters', () {
    for (final note in portugueseNotes.keys) {
      expect(note, note.toLowerCase());
    }
  });
}
