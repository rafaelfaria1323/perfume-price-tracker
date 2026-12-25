import 'package:material_ui/material_ui.dart';

/// A bottle and its label (docs/look.md): the liquid's colour behind a white
/// label with one thin line, and everything else quiet.
abstract final class AppColors {
  static const ink = Color(0xFF1C2A35);
  static const quietInk = Color(0xFF51606B);
  static const juice = Color(0xFFDDCB62);
  static const paleJuice = Color(0xFFF4EFCB);
  static const glass = Color(0xFFEFF3F4);
  static const line = Color(0xFFC3CDD2);
  static const label = Color(0xFFFFFFFF);
  static const warning = Color(0xFF8A2342);

  // The price chart's lines, told apart also by who does not see every
  // colour (docs/look.md): change them together.
  static const bottleLine = Color(0xFF1757AC);
  static const testerLine = Color(0xFFD95A16);
  static const giftSetLine = Color(0xFF00A888);
  static const refillLine = Color(0xFFA8347A);
}

/// Labels are cut paper: their corners are nearly square.
const labelShape = RoundedRectangleBorder(
  borderRadius: BorderRadius.all(Radius.circular(3)),
);

abstract final class AppTheme {
  static final light = _make();

  static ThemeData _make() {
    const scheme = ColorScheme.light(
      primary: AppColors.ink,
      onPrimary: AppColors.label,
      secondary: AppColors.juice,
      onSecondary: AppColors.ink,
      surface: AppColors.glass,
      onSurface: AppColors.ink,
      onSurfaceVariant: AppColors.quietInk,
      outline: AppColors.quietInk,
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
      // The name on the label.
      headlineMedium: style(30, .w500, 1.12),
      // Section titles.
      titleLarge: style(21, .w500),
      // Prices.
      titleMedium: style(20, .w600),
      // A name in a list.
      titleSmall: style(18, .w500),
      bodyLarge: style(17, .w400),
      bodyMedium: style(16, .w400),
      bodySmall: style(14.5, .w400).copyWith(color: AppColors.quietInk),
      labelLarge: style(16, .w500),
    );
    return ThemeData(
      colorScheme: scheme,
      scaffoldBackgroundColor: AppColors.glass,
      fontFamily: 'Jost',
      textTheme: text,
      dividerTheme: const DividerThemeData(
        color: AppColors.line,
        space: 1,
        thickness: 1,
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(
        color: AppColors.ink,
        linearTrackColor: AppColors.paleJuice,
      ),
      inputDecorationTheme: const InputDecorationTheme(
        filled: true,
        fillColor: AppColors.label,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.all(Radius.circular(3)),
          borderSide: BorderSide(color: AppColors.ink),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.all(Radius.circular(3)),
          borderSide: BorderSide(color: AppColors.ink),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.all(Radius.circular(3)),
          borderSide: BorderSide(color: AppColors.ink, width: 2),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          shape: labelShape,
          minimumSize: const Size(64, 48),
          textStyle: text.labelLarge,
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        // Reads as a link, so it starts where the text does.
        style: TextButton.styleFrom(
          shape: labelShape,
          padding: EdgeInsets.zero,
          textStyle: text.labelLarge!.copyWith(
            decoration: TextDecoration.underline,
          ),
        ),
      ),
      chipTheme: ChipThemeData(
        shape: labelShape,
        side: const BorderSide(color: AppColors.quietInk),
        backgroundColor: AppColors.label,
        selectedColor: AppColors.ink,
        checkmarkColor: AppColors.label,
        showCheckmark: false,
        labelStyle: text.labelLarge!.copyWith(
          color: WidgetStateColor.resolveWith(
            (states) => states.contains(WidgetState.selected)
                ? AppColors.label
                : AppColors.ink,
          ),
        ),
      ),
    );
  }
}
