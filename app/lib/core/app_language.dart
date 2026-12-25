enum AppLanguage(final String code) {
  portuguese('pt'),
  english('en');

  /// The language of [code]; Portuguese when it is not one of ours.
  static AppLanguage fromCode(String? code) => values.firstWhere(
    (language) => language.code == code,
    orElse: () => portuguese,
  );
}
