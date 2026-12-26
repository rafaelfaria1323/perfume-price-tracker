import 'package:material_ui/material_ui.dart';

/// "O frasco" (docs/look.md): white pages, ink, and the colour of each
/// perfume's liquid.
abstract final class AppColors {
  static const ink = Color(0xFF1C2A35);
  static const quietInk = Color(0xFF4A5964);
  static const page = Color(0xFFFFFFFF);

  /// Behind what stands apart from the page: the search, choices, cards.
  static const surface = Color(0xFFE8EDF0);
  static const line = Color(0xFFD9E0E4);
  static const fieldLine = Color(0xFF5E6D78);
  static const grip = Color(0xFF8C9AA2);
  static const warning = Color(0xFF8A2342);

  // What is in a drawing, by the scent. No scent is lilac: that is a perfume
  // whose family is not known.
  static const floral = Liquid(
    Color(0xFFEFA3B4),
    Color(0xFFC4607A),
    Color(0xFFFBE3E8),
  );
  static const fresh = Liquid(
    Color(0xFF8CC3D9),
    Color(0xFF3F86A3),
    Color(0xFFDFF0F6),
  );
  static const amber = Liquid(
    Color(0xFFE0A458),
    Color(0xFFA8691F),
    Color(0xFFFAEBD6),
  );
  static const citrus = Liquid(
    Color(0xFFC9D66B),
    Color(0xFF8C9A2C),
    Color(0xFFF1F5D6),
  );
  static const lilac = Liquid(
    Color(0xFFB9A9DA),
    Color(0xFF7D68AD),
    Color(0xFFEEE9F7),
  );

  /// Grey is only for what is sold out.
  static const soldOut = Liquid(Color(0xFFE3E8EB), Color(0xFF8C9AA2), surface);

  /// An empty bottle: there is nothing here.
  static const empty = Liquid(page, line, page);

  // The price chart's lines, told apart also by who does not see every
  // colour (docs/look.md): change them together.
  static const bottleLine = Color(0xFF1757AC);
  static const testerLine = Color(0xFFD95A16);
  static const giftSetLine = Color(0xFF00A888);
  static const refillLine = Color(0xFFA8347A);
}

/// The [liquid], its [deep] shade, and the pale [tile] a drawing stands on.
class const Liquid(final Color liquid, final Color deep, final Color tile);

/// A field with its name inside: an outline without a gap for the name.
class const FieldBorder({super.borderSide, super.borderRadius})
    extends OutlineInputBorder {
  @override
  bool get isOutline => false;

  @override
  FieldBorder copyWith({
    BorderSide? borderSide,
    BorderRadius? borderRadius,
    double? gapPadding,
  }) => FieldBorder(
    borderSide: borderSide ?? this.borderSide,
    borderRadius: borderRadius ?? this.borderRadius,
  );

  @override
  ShapeBorder? lerpFrom(ShapeBorder? a, double t) =>
      a is FieldBorder ? _lerp(a, this, t) : super.lerpFrom(a, t);

  @override
  ShapeBorder? lerpTo(ShapeBorder? b, double t) =>
      b is FieldBorder ? _lerp(this, b, t) : super.lerpTo(b, t);

  static FieldBorder _lerp(FieldBorder a, FieldBorder b, double t) =>
      FieldBorder(
        borderSide: BorderSide.lerp(a.borderSide, b.borderSide, t),
        borderRadius: BorderRadius.lerp(a.borderRadius, b.borderRadius, t)!,
      );

  @override
  void paint(
    Canvas canvas,
    Rect rect, {
    double? gapStart,
    double gapExtent = 0,
    double gapPercentage = 0,
    TextDirection? textDirection,
  }) => super.paint(canvas, rect, textDirection: textDirection);
}

abstract final class AppTheme {
  static final light = _make();

  static ThemeData _make() {
    const scheme = ColorScheme.light(
      primary: AppColors.ink,
      onPrimary: AppColors.page,
      secondary: AppColors.surface,
      onSecondary: AppColors.ink,
      surface: AppColors.page,
      onSurface: AppColors.ink,
      onSurfaceVariant: AppColors.quietInk,
      outline: AppColors.fieldLine,
      outlineVariant: AppColors.line,
      error: AppColors.warning,
    );
    TextStyle style(double size, FontWeight weight, [double height = 1.35]) =>
        TextStyle(
          fontFamily: 'Jost',
          fontSize: size,
          fontWeight: weight,
          height: height,
          letterSpacing: 0,
          color: AppColors.ink,
        );
    final text = TextTheme(
      // The perfume's name on its page.
      displaySmall: style(38, .w600, 1.08),
      // The price of a target that was reached.
      headlineLarge: style(34, .w600, 1.1),
      // The name of a page.
      headlineMedium: style(28, .w600, 1.1),
      // A part of a page.
      titleLarge: style(21, .w600, 1.2),
      // Prices.
      titleMedium: style(20, .w600, 1.2),
      // A name in a list.
      titleSmall: style(18, .w600, 1.2),
      bodyLarge: style(17, .w400),
      bodyMedium: style(16, .w400),
      bodySmall: style(14.5, .w400).copyWith(color: AppColors.quietInk),
      // Buttons and choices.
      labelLarge: style(16, .w600),
      // The small tags.
      labelMedium: style(14, .w600, 1.4),
    );
    OutlineInputBorder field(Color color, double width) => FieldBorder(
      borderRadius: const BorderRadius.all(Radius.circular(12)),
      borderSide: BorderSide(color: color, width: width),
    );
    return ThemeData(
      colorScheme: scheme,
      scaffoldBackgroundColor: AppColors.page,
      fontFamily: 'Jost',
      textTheme: text,
      dividerTheme: const DividerThemeData(
        color: AppColors.line,
        space: 1,
        thickness: 1,
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(
        color: AppColors.ink,
        linearTrackColor: AppColors.line,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.page,
        labelStyle: text.bodyLarge!.copyWith(color: AppColors.quietInk),
        floatingLabelStyle: text.bodyLarge!.copyWith(color: AppColors.quietInk),
        hintStyle: text.bodyLarge!.copyWith(color: AppColors.quietInk),
        helperStyle: text.bodySmall,
        errorStyle: text.bodySmall!.copyWith(color: AppColors.warning),
        border: field(AppColors.fieldLine, 1.5),
        enabledBorder: field(AppColors.fieldLine, 1.5),
        focusedBorder: field(AppColors.ink, 2),
        errorBorder: field(AppColors.warning, 1.5),
        focusedErrorBorder: field(AppColors.warning, 2),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(26)),
          ),
          minimumSize: const Size(64, 50),
          padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 10),
          textStyle: text.labelLarge!.copyWith(fontSize: 17),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        // Reads as a link, so it starts where the text does.
        style: TextButton.styleFrom(
          shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.all(Radius.circular(4)),
          ),
          padding: EdgeInsets.zero,
          minimumSize: const Size(0, 48),
          textStyle: text.labelLarge!.copyWith(
            decoration: TextDecoration.underline,
          ),
        ),
      ),
      chipTheme: ChipThemeData(
        shape: const StadiumBorder(),
        side: BorderSide.none,
        backgroundColor: AppColors.surface,
        selectedColor: AppColors.ink,
        showCheckmark: false,
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 7),
        labelStyle: text.labelLarge!.copyWith(
          fontWeight: FontWeight.w500,
          color: WidgetStateColor.resolveWith(
            (states) => states.contains(WidgetState.selected)
                ? AppColors.page
                : AppColors.ink,
          ),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        height: 68,
        backgroundColor: AppColors.page,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        indicatorColor: AppColors.surface,
        iconTheme: WidgetStateProperty.resolveWith(
          (states) => IconThemeData(color: _navigation(states)),
        ),
        labelTextStyle: WidgetStateProperty.resolveWith(
          (states) => text.labelMedium!.copyWith(
            fontWeight: FontWeight.w500,
            color: _navigation(states),
          ),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: AppColors.page,
        surfaceTintColor: Colors.transparent,
        showDragHandle: true,
        dragHandleColor: AppColors.grip,
        dragHandleSize: Size(40, 4),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
      ),
      menuTheme: const MenuThemeData(
        style: MenuStyle(
          backgroundColor: WidgetStatePropertyAll(AppColors.page),
          surfaceTintColor: WidgetStatePropertyAll(Colors.transparent),
          shape: WidgetStatePropertyAll(
            RoundedRectangleBorder(
              borderRadius: BorderRadius.all(Radius.circular(12)),
            ),
          ),
        ),
      ),
      menuButtonTheme: MenuButtonThemeData(
        style: ButtonStyle(
          textStyle: WidgetStatePropertyAll(text.bodyLarge),
          padding: const WidgetStatePropertyAll(
            EdgeInsets.symmetric(horizontal: 18, vertical: 8),
          ),
        ),
      ),
    );
  }

  static Color _navigation(Set<WidgetState> states) =>
      states.contains(WidgetState.selected)
      ? AppColors.ink
      : AppColors.quietInk;
}
