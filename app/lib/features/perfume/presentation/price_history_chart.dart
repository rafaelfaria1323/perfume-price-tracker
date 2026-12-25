import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../domain/offer.dart';
import '../domain/price_history.dart';
import 'offer_text.dart';

/// How each type is drawn: told apart by its colour and by its dashes.
({Color color, List<double> dashes}) _lineOf(OfferType type) => switch (type) {
  .bottle => (color: AppColors.bottleLine, dashes: const []),
  .tester => (color: AppColors.testerLine, dashes: const [7, 3]),
  .giftSet => (color: AppColors.giftSetLine, dashes: const [2, 3]),
  .refill => (color: AppColors.refillLine, dashes: const [9, 3, 2, 3]),
};

/// The lowest price of each day, a line per type, and under it the prices of
/// one day: the last, or the one touched. Expects a history that is enough.
class const PriceHistoryChart(final PriceHistory history, {super.key})
    extends StatefulWidget {
  @override
  State<PriceHistoryChart> createState() => _PriceHistoryChartState();
}

class _PriceHistoryChartState extends State<PriceHistoryChart> {
  static const _height = 170.0;

  DateTime? _touched;

  DateTime get _day {
    final PriceHistory(:first, :last) = widget.history;
    final day = _touched ?? last;
    // Another size or type may have fewer days.
    return day.isBefore(first) || day.isAfter(last) ? last : day;
  }

  void _touch(double x, _Plot plot) => setState(() => _touched = plot.dayAt(x));

  void Function()? _move(int days) {
    final day = _day.add(Duration(days: days));
    final PriceHistory(:first, :last) = widget.history;
    if (day.isBefore(first) || day.isAfter(last)) return null;
    return () => setState(() => _touched = day);
  }

  /// "25/12/2026: Frasco 87,50 €, Tester sem preço".
  String _read(BuildContext context, DateTime day) {
    final prices = [
      for (final type in widget.history.types)
        '${typeName(context.strings, type)} ${_price(context, type, day)}',
    ];
    return '${Formatters.day(day)}: ${prices.join(', ')}';
  }

  String _price(BuildContext context, OfferType type, DateTime day) =>
      switch (widget.history.at(type, day)) {
        final cents? => Formatters.price(cents, context.language),
        null => context.strings.historyNoPrice,
      };

  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final history = widget.history;
    final day = _day;
    final later = _move(1);
    final earlier = _move(-1);
    return Column(
      crossAxisAlignment: .stretch,
      children: [
        LayoutBuilder(
          builder: (context, constraints) {
            final plot = _Plot(
              history: history,
              size: Size(constraints.maxWidth, _height),
              labels: [
                for (final cents in history.ticks)
                  TextPainter(
                    text: TextSpan(
                      text: Formatters.euros(cents, context.language),
                      style: text.bodySmall,
                    ),
                    textDirection: TextDirection.ltr,
                    textScaler: MediaQuery.textScalerOf(context),
                  )..layout(),
              ],
            );
            return Semantics(
              label: strings.history,
              value: _read(context, day),
              increasedValue: later == null
                  ? null
                  : _read(context, day.add(const Duration(days: 1))),
              decreasedValue: earlier == null
                  ? null
                  : _read(context, day.subtract(const Duration(days: 1))),
              onIncrease: later,
              onDecrease: earlier,
              child: MouseRegion(
                onHover: (event) => _touch(event.localPosition.dx, plot),
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTapDown: (tap) => _touch(tap.localPosition.dx, plot),
                  onHorizontalDragStart: (drag) =>
                      _touch(drag.localPosition.dx, plot),
                  onHorizontalDragUpdate: (drag) =>
                      _touch(drag.localPosition.dx, plot),
                  child: CustomPaint(
                    size: plot.size,
                    painter: _Painter(plot, day),
                  ),
                ),
              ),
            );
          },
        ),
        const SizedBox(height: 4),
        ExcludeSemantics(
          child: Wrap(
            alignment: .spaceBetween,
            spacing: 12,
            children: [
              Text(Formatters.day(history.first), style: text.bodySmall),
              Text(Formatters.day(history.last), style: text.bodySmall),
            ],
          ),
        ),
        const SizedBox(height: 12),
        // Read out with the chart.
        ExcludeSemantics(
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              Text(Formatters.day(day), style: text.labelLarge),
              for (final type in history.types)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Row(
                    children: [
                      CustomPaint(
                        size: const Size(26, 10),
                        painter: _KeyPainter(type),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Wrap(
                          spacing: 8,
                          children: [
                            Text(
                              _price(context, type, day),
                              style: text.labelLarge,
                            ),
                            Text(
                              typeName(strings, type),
                              style: text.bodyMedium,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 6),
        Text(strings.historyNote, style: text.bodySmall),
      ],
    );
  }
}

/// Where a day and a price are.
class _Plot({
  required final PriceHistory history,
  required final Size size,

  /// One for each of the history's ticks.
  required final List<TextPainter> labels,
}) {
  late final List<int> ticks = history.ticks;
  late final DateTime _first = history.first;
  late final int _days = history.last.difference(_first).inDays;
  late final Rect area = Rect.fromLTRB(
    labels.map((label) => label.width).reduce(max) + 8,
    labels.first.height / 2,
    // Room for half a marker.
    size.width - 6,
    size.height - max(labels.first.height / 2, 6),
  );

  double x(DateTime day) =>
      area.left + area.width * day.difference(_first).inDays / _days;

  double y(int cents) =>
      area.bottom -
      area.height * (cents - ticks.first) / (ticks.last - ticks.first);

  DateTime dayAt(double x) {
    final along = ((x - area.left) / area.width).clamp(0, 1);
    return _first.add(Duration(days: (along * _days).round()));
  }
}

class const _Painter(final _Plot plot, final DateTime day)
    extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final _Plot(:area, :history) = plot;
    final grid = Paint()..color = AppColors.line;
    for (final (index, cents) in plot.ticks.indexed) {
      final y = plot.y(cents);
      canvas.drawLine(Offset(area.left, y), Offset(area.right, y), grid);
      final label = plot.labels[index];
      label.paint(
        canvas,
        Offset(area.left - 8 - label.width, y - label.height / 2),
      );
    }
    canvas.drawLine(
      Offset(plot.x(day), area.top),
      Offset(plot.x(day), area.bottom),
      Paint()..color = AppColors.quietInk,
    );
    for (final type in history.types) {
      final (:color, :dashes) = _lineOf(type);
      final stroke = Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2;
      for (final part in history.parts(type)) {
        final start = Offset(plot.x(part.first.day), plot.y(part.first.cents));
        if (part.length == 1) {
          canvas.drawCircle(start, 2, Paint()..color = color);
          continue;
        }
        // In steps: a price holds until the day it changes.
        final path = Path()..moveTo(start.dx, start.dy);
        for (final (index, point) in part.indexed.skip(1)) {
          path
            ..lineTo(plot.x(point.day), plot.y(part[index - 1].cents))
            ..lineTo(plot.x(point.day), plot.y(point.cents));
        }
        _drawDashed(canvas, path, dashes, stroke);
      }
    }
    for (final type in history.types) {
      final cents = history.at(type, day);
      if (cents == null) continue;
      final at = Offset(plot.x(day), plot.y(cents));
      canvas
        ..drawCircle(at, 6, Paint()..color = AppColors.glass)
        ..drawCircle(at, 4, Paint()..color = _lineOf(type).color);
    }
  }

  @override
  bool shouldRepaint(_Painter old) => old.plot != plot || old.day != day;
}

/// A type's line beside its name.
class const _KeyPainter(final OfferType type) extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final (:color, :dashes) = _lineOf(type);
    _drawDashed(
      canvas,
      Path()
        ..moveTo(0, size.height / 2)
        ..lineTo(size.width, size.height / 2),
      dashes,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );
  }

  @override
  bool shouldRepaint(_KeyPainter old) => old.type != type;
}

/// [dashes]: drawn, skipped, drawn, skipped… Empty: one whole line.
void _drawDashed(Canvas canvas, Path path, List<double> dashes, Paint paint) {
  if (dashes.isEmpty) {
    canvas.drawPath(path, paint);
    return;
  }
  for (final metric in path.computeMetrics()) {
    var at = 0.0;
    for (var index = 0; at < metric.length; index++) {
      final length = dashes[index % dashes.length];
      if (index.isEven) {
        canvas.drawPath(metric.extractPath(at, at + length), paint);
      }
      at += length;
    }
  }
}
