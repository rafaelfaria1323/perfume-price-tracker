import 'package:equatable/equatable.dart';

import 'scent_family.dart';

class const Perfume({
  required final int id,

  /// Null until one of its pages was read: the lists only give a name.
  final String? brand,
  required final String name,
  required final String concentration,

  /// 'm', 'w', or empty when no shop says.
  final String gender = '',
  final ScentFamily? family,
  final PerfumeNotes? notes,
}) extends Equatable {
  factory Perfume.fromJson(Map<String, dynamic> json) => Perfume(
    id: json['id'] as int,
    brand: json['brand'] as String?,
    name: json['name'] as String,
    concentration: json['concentration'] as String,
    gender: json['gender'] as String,
    family: ScentFamily.fromScento(json['family'] as String?),
    notes: switch (json['info']) {
      final Map<String, dynamic> info => PerfumeNotes.fromJson(info),
      _ => null,
    },
  );

  /// The columns [Perfume.fromJson] reads.
  static const columns =
      'id, brand, name, gender, concentration, info, family:scent_family';

  @override
  List<Object?> get props => [
    id,
    brand,
    name,
    concentration,
    gender,
    family,
    notes,
  ];
}

/// What it smells of, from Scento, credited with a link to [page].
class const PerfumeNotes({
  final List<String> top = const [],
  final List<String> heart = const [],
  final List<String> base = const [],

  /// The notes in one list, when there is no pyramid.
  final List<String> all = const [],
  final String page = '',
}) extends Equatable {
  factory PerfumeNotes.fromJson(Map<String, dynamic> json) {
    List<String> words(String key) => switch (json[key]) {
      final List<dynamic> list => list.whereType<String>().toList(),
      _ => const [],
    };
    return PerfumeNotes(
      top: words('top'),
      heart: words('heart'),
      base: words('base'),
      all: words('notes'),
      page: json['page'] as String? ?? '',
    );
  }

  bool get isEmpty =>
      top.isEmpty && heart.isEmpty && base.isEmpty && all.isEmpty;

  @override
  List<Object?> get props => [top, heart, base, all, page];
}

/// "eau de parfum" as it is written on a box, in either language.
String concentrationName(String concentration) => concentration
    .split(' ')
    .map(
      (word) => word == 'de' ? word : word[0].toUpperCase() + word.substring(1),
    )
    .join(' ');
