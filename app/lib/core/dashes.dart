import 'package:material_ui/material_ui.dart';

/// [dashes]: drawn, skipped, drawn, skipped… Empty: one whole line.
void drawDashed(Canvas canvas, Path path, List<double> dashes, Paint paint) {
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
