import '../../../core/app_language.dart';
import '../../../core/strings.dart';
import '../domain/perfume.dart';
import '../domain/scent_family.dart';
import 'note_names.dart';

/// "Eau de Parfum para mulher, floral".
String perfumeKind(
  AppLocalizations strings,
  String concentration,
  String gender, [
  ScentFamily? family,
]) => [
  switch (gender) {
    'm' => '${concentrationName(concentration)} ${strings.forMen}',
    'w' => '${concentrationName(concentration)} ${strings.forWomen}',
    _ => concentrationName(concentration),
  },
  if (family != null) strings.familyName(family.name),
].join(', ');

/// "Pera, bergamota". Scento writes the notes in English; one we have no word
/// for stays as it is.
String notesText(List<String> notes, AppLanguage language) {
  if (language == .english) return notes.join(', ');
  final text = notes
      .map((note) => portugueseNotes[note.toLowerCase()] ?? note)
      .join(', ');
  return text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);
}
