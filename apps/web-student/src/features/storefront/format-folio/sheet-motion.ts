const clampShare = (value: number) => Math.max(0, Math.min(1, value));

/** The two halves of each sheet share one slice: the copy moves vertically and
 * the diagram horizontally. Retargeting keeps the visible slices and their
 * velocities, so reversing a turn or skipping the middle tab doesn't flash. */
export function createSheetMotion(sheets: HTMLElement[], initial: number, motion: MediaQueryList) {
  const layers = sheets.map((sheet, i) => ({
    sheet,
    share: Number(i === initial),
    goal: Number(i === initial),
    velocity: 0,
  }));
  let frame = 0;
  let previousTime = 0;
  let rate = 30;

  function paint() {
    const total = layers.reduce((sum, layer) => sum + clampShare(layer.share), 0) || 1;
    let start = 0;
    for (const { sheet, share } of layers) {
      const size = clampShare(share) / total;
      const end = Math.max(0, 1 - start - size);
      if (size < 0.0001) {
        sheet.style.visibility = "hidden";
        sheet.style.opacity = "0";
      } else {
        sheet.style.visibility = "visible";
        sheet.style.opacity = String(Math.min(1, size * 12) * (0.91 + 0.09 * size));
        sheet.style.setProperty("--sheet-start", `${start * 100}%`);
        sheet.style.setProperty("--sheet-end", `${end * 100}%`);
        sheet.style.setProperty("--sheet-scale", String(1 - Math.abs(start - end) * 0.009));
      }
      start += size;
    }
  }

  function tick(now: number) {
    const dt = Math.min(0.06, Math.max(0.001, (now - previousTime) / 1000));
    previousTime = now;
    const decay = Math.exp(-rate * dt);
    let moving = false;
    for (const layer of layers) {
      // Exact step of a critically damped spring, independent of refresh rate.
      const distance = layer.share - layer.goal;
      const slope = layer.velocity + rate * distance;
      layer.share = layer.goal + (distance + slope * dt) * decay;
      layer.velocity = (layer.velocity - rate * slope * dt) * decay;
      if (Math.abs(layer.share - layer.goal) < 0.001 && Math.abs(layer.velocity) < 0.045) {
        layer.share = layer.goal;
        layer.velocity = 0;
      } else {
        moving = true;
      }
    }
    paint();
    frame = moving ? requestAnimationFrame(tick) : 0;
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function turn(position: number, dragging = false) {
    rate = dragging ? 50 : 30;
    for (const [i, layer] of layers.entries()) {
      layer.goal = Math.max(0, 1 - Math.abs(i - position));
      if (layer.goal > 0) layer.sheet.style.visibility = "visible";
      if (motion.matches) {
        layer.share = layer.goal;
        layer.velocity = 0;
      }
    }
    if (motion.matches) {
      stop();
      paint();
    } else if (!frame && layers.some((layer) => layer.share !== layer.goal || layer.velocity !== 0)) {
      previousTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  paint();
  return { turn, stop };
}
