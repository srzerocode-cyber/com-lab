// ภาพบนจอตัวอย่าง เขียนเองเพื่อการเรียน ไม่ได้ลอกหน้าจอของเมนบอร์ดรุ่นใด
const FONT = '"IBM Plex Sans Thai", "Leelawadee UI", sans-serif';

export function drawScreen(canvas, state, result) {
  const g = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const write = (words, x, y, size, color, weight = 500, align = 'left') => {
    g.font = `${weight} ${size}px ${FONT}`;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(words, x, y);
  };
  g.fillStyle = '#05070a';
  g.fillRect(0, 0, w, h);
  if (!state.power) return;
  if (!result.picture) return write('ไม่มีสัญญาณภาพ', w / 2, h / 2 + 14, 46, '#7d8794', 500, 'center');

  g.fillStyle = '#10254d';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#2460ed';
  g.fillRect(0, 0, w, 92);
  write('ตรวจอุปกรณ์ก่อนเริ่มระบบ (ตัวอย่าง)', 40, 62, 40, '#fff', 600);
  const rows = [
    ['CPU', 'พบ', true],
    ['RAM', `พบ ${result.ram} จาก 2 แผง`, result.ram === 2],
    ['SSD M.2', result.ssd ? 'พบ' : 'ไม่พบ', result.ssd],
    ['ฮาร์ดดิสก์ SATA', result.hdd ? 'พบ' : 'ไม่พบ', result.hdd],
    ['พัดลม CPU', result.fanTurns ? 'หมุน' : 'ไม่หมุน', result.fanTurns],
    ['อุณหภูมิ CPU', result.overheats ? 'สูงขึ้นเร็วผิดปกติ' : 'ปกติ', !result.overheats],
  ];
  rows.forEach(([name, value, good], i) => {
    const y = 160 + i * 62;
    write(name, 40, y, 38, '#cfe0ff');
    write(value, w - 40, y, 38, good ? '#8ff0b8' : '#ffb1a0', 600, 'right');
  });
}
