// สร้างไฟล์รายงาน CSV ที่เปิดใน Excel แล้วภาษาไทยไม่เพี้ยน
function cell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // กันข้อความที่ Excel จะตีความเป็นสูตร
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function downloadCsv(fileName, headers, rows) {
  const lines = [headers, ...rows].map((row) => row.map(cell).join(','));
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
