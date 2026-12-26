import 'package:material_ui/material_ui.dart';

import '../features/perfume/domain/offer.dart';
import '../features/perfume/domain/scent_family.dart';
import 'dashes.dart';
import 'theme.dart';

/// The colours of a perfume; lilac while its [family] is not known.
Liquid liquidOf(ScentFamily? family) => switch (family?.scent) {
  .floral => AppColors.floral,
  .fresh => AppColors.fresh,
  .amber => AppColors.amber,
  .citrus => AppColors.citrus,
  null => AppColors.lilac,
};

/// What is sold, drawn: a bottle, a tester without its cap, a wrapped set or a
/// refill pouch. Says nothing to a screen reader: what it shows is always
/// written beside it.
class const BottleDrawing({
  super.key,
  final OfferType type = .bottle,
  required final Liquid liquid,
  required final double width,
}) extends StatelessWidget {
  static double heightFor(double width) =>
      width * _Drawing.size.height / _Drawing.size.width;

  @override
  Widget build(BuildContext context) => CustomPaint(
    size: Size(width, heightFor(width)),
    painter: _Drawing(type, liquid),
  );
}

class const _Drawing(final OfferType type, final Liquid colours)
    extends CustomPainter {
  /// What the numbers below count in.
  static const size = Size(100, 127);

  static final _ink = Paint()..color = AppColors.ink;
  static final _paper = Paint()..color = AppColors.page;
  static final _neck = Paint()..color = AppColors.ink.withValues(alpha: 0.5);

  static Paint _line([double width = 2.5, Color color = AppColors.ink]) =>
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = width
        ..strokeJoin = StrokeJoin.round;

  @override
  void paint(Canvas canvas, Size into) {
    canvas
      ..save()
      ..scale(into.width / size.width);
    switch (type) {
      case .bottle:
        canvas
          ..drawRect(const Rect.fromLTWH(43, 28, 14, 9), _neck)
          ..drawRRect(_rounded(37, 3, 26, 25, 2), _ink);
        _glass(canvas);
      case .tester:
        drawDashed(canvas, Path()..addRRect(_rounded(37, 3, 26, 25, 2)), const [
          4,
          4,
        ], _line(2));
        canvas
          ..drawRect(const Rect.fromLTWH(43, 25, 14, 12), _neck)
          ..drawRRect(_rounded(46, 15, 8, 10, 1.5), _ink);
        _glass(canvas);
      case .giftSet:
        _box(canvas);
      case .refill:
        _pouch(canvas);
    }
    canvas.restore();
  }

  void _glass(Canvas canvas) {
    final glass = _rounded(12, 37, 76, 88, 9);
    canvas
      ..drawRRect(glass, _paper)
      ..drawRRect(
        RRect.fromLTRBAndCorners(
          17,
          58,
          83,
          120,
          bottomLeft: const Radius.circular(8),
          bottomRight: const Radius.circular(8),
        ),
        Paint()..color = colours.liquid,
      )
      ..drawRect(
        const Rect.fromLTWH(17, 58, 66, 5),
        Paint()..color = colours.deep.withValues(alpha: 0.55),
      )
      ..drawLine(
        const Offset(23, 68),
        const Offset(23, 108),
        _line(4, AppColors.page.withValues(alpha: 0.55))
          ..strokeCap = StrokeCap.round,
      )
      ..drawRRect(glass, _line());
    _label(canvas, const Rect.fromLTWH(33, 74, 34, 28));
  }

  void _label(Canvas canvas, Rect paper) {
    final Offset(:dx, :dy) = paper.center;
    canvas
      ..drawRect(paper, _paper)
      ..drawLine(Offset(dx - 11, dy - 4), Offset(dx + 11, dy - 4), _line(2))
      ..drawLine(Offset(dx - 7, dy + 4), Offset(dx + 7, dy + 4), _line(2));
  }

  void _box(Canvas canvas) {
    final box = _rounded(10, 42, 80, 82, 3);
    final paper = Paint()..color = colours.liquid;
    final ribbon = _line(9, colours.deep);
    final bow = Path()
      ..moveTo(50, 42)
      ..cubicTo(28, 38, 24, 18, 36, 18)
      ..cubicTo(45, 18, 50, 32, 50, 42)
      ..cubicTo(50, 32, 55, 18, 64, 18)
      ..cubicTo(76, 18, 72, 38, 50, 42)
      ..close();
    canvas
      ..drawRRect(box, paper)
      ..drawLine(const Offset(50, 42), const Offset(50, 124), ribbon)
      ..drawLine(const Offset(10, 70), const Offset(90, 70), ribbon)
      ..drawRRect(box, _line())
      ..drawPath(bow, paper)
      ..drawPath(bow, _line());
  }

  void _pouch(Canvas canvas) {
    const corner = Radius.circular(8);
    final pouch = Path()
      ..moveTo(20, 40)
      ..lineTo(80, 40)
      ..lineTo(86, 116)
      ..arcToPoint(const Offset(78, 124), radius: corner)
      ..lineTo(22, 124)
      ..arcToPoint(const Offset(14, 116), radius: corner)
      ..close();
    final top = Path()
      ..addPolygon(const [
        Offset(20, 40),
        Offset(80, 40),
        Offset(81, 52),
        Offset(19, 52),
      ], true);
    canvas
      ..drawPath(pouch, Paint()..color = colours.liquid)
      ..drawPath(pouch, _line())
      ..drawPath(top, _paper)
      ..drawPath(top, _line())
      ..drawRRect(_rounded(40, 26, 20, 14, 2), _ink);
    _label(canvas, const Rect.fromLTWH(34, 72, 32, 28));
  }

  static RRect _rounded(double x, double y, double w, double h, double r) =>
      RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), Radius.circular(r));

  @override
  bool shouldRepaint(_Drawing old) =>
      old.type != type || old.colours != colours;
}

/// One drawing of each type on a shelf, for the pages without a perfume. Two
/// rows of two when the names are written large.
class const BottleShelf({
  super.key,

  /// Of each type, in the order of [OfferType].
  required final List<Liquid> liquids,

  /// Written under them.
  final List<String>? names,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    if (!largeText(context)) return _shelf(context, OfferType.values);
    return Column(
      children: [
        _shelf(context, OfferType.values.sublist(0, 2)),
        const SizedBox(height: 16),
        _shelf(context, OfferType.values.sublist(2)),
      ],
    );
  }

  Widget _shelf(BuildContext context, List<OfferType> types) => Column(
    crossAxisAlignment: .stretch,
    children: [
      Row(
        crossAxisAlignment: .end,
        children: [
          for (final type in types)
            Expanded(
              child: Center(
                heightFactor: 1,
                child: BottleDrawing(
                  type: type,
                  liquid: liquids[type.index],
                  width: 58,
                ),
              ),
            ),
        ],
      ),
      const ShelfLine(),
      if (names case final names?)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Row(
            crossAxisAlignment: .start,
            children: [
              for (final type in types)
                Expanded(
                  child: Text(
                    names[type.index],
                    textAlign: .center,
                    style: Theme.of(context).textTheme.bodySmall!
                        .copyWith(color: AppColors.ink),
                  ),
                ),
            ],
          ),
        ),
    ],
  );
}

/// What the drawings stand on.
class const ShelfLine({super.key}) extends StatelessWidget {
  static const height = 4.0;

  @override
  Widget build(BuildContext context) => const SizedBox(
    height: height,
    child: ColoredBox(color: AppColors.ink),
  );
}

/// Whether the text is too large to put things side by side.
bool largeText(BuildContext context) =>
    MediaQuery.textScalerOf(context).scale(16) >= 21;
