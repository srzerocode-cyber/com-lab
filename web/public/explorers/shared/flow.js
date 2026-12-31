// วาดเส้นแสดงทิศทับบนโมเดล: รางบาง มีขีดแสงวิ่ง วงกลมโปร่งคือต้นทาง วงกลมทึบคือปลายทาง
// lines = [[สี, [{ x, y }, ...]], ...] ตำแหน่งเป็นพิกเซลบนจอ
export function drawFlows(svg, lines, still) {
  const colors = lines.map(([color]) => color).join();
  if (svg.dataset.colors !== colors) {
    svg.dataset.colors = colors;
    svg.innerHTML = lines
      .map(
        ([color]) =>
          `<g style="--c:${color}"><path class="track"/><path class="line"/><path class="run" pathLength="100"/><circle r="4"/><circle class="to" r="6"/></g>`,
      )
      .join('');
  }
  lines.forEach(([, points], i) => {
    const group = svg.children[i];
    group.style.display = points.length < 2 ? 'none' : '';
    if (points.length < 2) return;
    const d = roundedPath(points);
    for (const path of group.querySelectorAll('path')) path.setAttribute('d', d);
    const [from, to] = group.querySelectorAll('circle');
    place(from, points[0]);
    place(to, points.at(-1));
  });
  svg.toggleAttribute('data-still', still);
}

function place(circle, { x, y }) {
  circle.setAttribute('cx', x.toFixed(1));
  circle.setAttribute('cy', y.toFixed(1));
}

// มุมหักโค้งมน รัศมีไม่เกินครึ่งหนึ่งของช่วงที่สั้นกว่า
function roundedPath(points, radius = 18) {
  const at = ({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const toward = (a, b, r) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const k = length ? Math.min(0.5, r / length) : 0;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  };
  let d = `M${at(points[0])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i];
    d += `L${at(toward(corner, points[i - 1], radius))}Q${at(corner)} ${at(toward(corner, points[i + 1], radius))}`;
  }
  return `${d}L${at(points.at(-1))}`;
}
