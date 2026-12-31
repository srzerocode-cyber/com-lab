// แสดงข้อความบทเรียนจากฐานข้อมูล
// รองรับ ## หัวข้อ, - รายการ, 1. ลำดับ, **ตัวหนา**, ตาราง | |, ? คำถามพร้อมเฉลย, !! ตัวอย่าง และ ::ชื่อโมเดล
// ไม่แปลงเป็น HTML ตรง จึงใส่สคริปต์แฝงไม่ได้
import { lazy, Suspense } from 'react';
import { Box, ChevronDown, Lightbulb } from 'lucide-react';
import ExplorerCard from '@/components/learning/ExplorerCard';
import TypingFlow from '@/components/learning/TypingFlow';
import { PageLoading } from '@/components/ui/States';

const HddModel = lazy(() => import('@/components/learning/hdd/HddModel'));

const inline = (text) =>
  text
    .split(/(\*\*[^*]+\*\*)/)
    .map((part, i) =>
      part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : (
        part
      ),
    );

// แปลงข้อความเป็นบล็อก บล็อกละหนึ่งชนิด
function toBlocks(text) {
  const blocks = [];
  for (const raw of text.replaceAll('\r', '').split('\n')) {
    const line = raw.trim();
    const last = blocks.at(-1);
    const heading = line.match(/^(#{1,3})\s+(.*)/);
    const bullet = line.match(/^[-*]\s+(.*)/);
    const number = line.match(/^\d+[.)]\s+(.*)/);
    const reveal = line.match(/^(\?|!!)\s+(.*)/);
    const special = line.match(/^::(\S+)\s*(.*)/);
    if (!line) blocks.push({ type: 'gap' });
    else if (special) blocks.push({ type: special[1], text: special[2] });
    else if (reveal)
      blocks.push({ type: reveal[1] === '?' ? 'question' : 'example', title: reveal[2], text: '' });
    else if (heading) blocks.push({ type: 'heading', text: heading[2] });
    else if (line.startsWith('|')) {
      const cells = line
        .slice(1, line.endsWith('|') ? -1 : undefined)
        .split('|')
        .map((cell) => cell.trim());
      if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue; // เส้นคั่นหัวตาราง
      if (last?.type === 'table') last.rows.push(cells);
      else blocks.push({ type: 'table', rows: [cells] });
    } else if (bullet || number) {
      const type = bullet ? 'ul' : 'ol';
      const item = (bullet ?? number)[1];
      if (last?.type === type) last.items.push(item);
      else blocks.push({ type, items: [item] });
    } else if (last && 'text' in last && ['p', 'question', 'example'].includes(last.type))
      last.text = `${last.text} ${line}`.trim();
    else blocks.push({ type: 'p', text: line });
  }
  return blocks.filter((block) => block.type !== 'gap');
}

// การ์ดที่วางต่อจากตำแหน่งโมเดลซึ่งยังไม่ได้ใส่ เพราะเนื้อหาก่อนหน้าพูดถึงอุปกรณ์นั้นด้วย
const extraCards = { เลนส์และเซนเซอร์กล้อง: 'mic', ชุดลำโพง: 'headset' };

// การ์ดที่วางใต้หัวข้อย่อย ใช้กับหัวข้อที่เนื้อหาไม่ได้เว้นตำแหน่งโมเดลไว้
const headingCards = {
  ภาพรวมทั้งเครื่อง: 'board',
  'วาง CPU ลงซ็อกเก็ต': 'cpu',
  ติดตั้งชุดระบายความร้อน: 'cooler',
  'ใส่ RAM ให้ถูกสล็อต': 'ram',
  'ใส่ SSD M.2': 'ssd',
  เตรียมเคสก่อนยกบอร์ด: 'case',
  ติดตั้งแหล่งจ่ายไฟ: 'psu',
  ติดตั้งการ์ดจอ: 'gpu',
  ถ้ายังไม่ปกติ: 'build',
};

export default function ReadingText({ text, showPlaceholders = false }) {
  return (
    <div className="reading">
      {toBlocks(text).map((block, i) => (
        <Block key={i} block={block} showPlaceholders={showPlaceholders} />
      ))}
    </div>
  );
}

function Block({ block, showPlaceholders }) {
  const { type, title, text, items, rows } = block;
  if (type === 'heading') {
    // ตัดเลขหัวข้อออกก่อนเทียบ เช่น 2.7
    const device = headingCards[text.replace(/^[\d.]+\s+/, '').trim()];
    return (
      <>
        <h3>{inline(text)}</h3>
        {device && <ExplorerCard device={device} />}
      </>
    );
  }
  if (type === 'ul' || type === 'ol') {
    const List = type;
    return (
      <List>
        {items.map((item, i) => (
          <li key={i}>{inline(item)}</li>
        ))}
      </List>
    );
  }
  if (type === 'table') return <LessonTable rows={rows} />;
  if (type === 'question' || type === 'example') {
    return (
      <details className={`reveal reveal--${type}`}>
        <summary>
          {type === 'example' && <Lightbulb size={20} aria-hidden />}
          <span>{inline(title)}</span>
          <ChevronDown size={18} aria-hidden />
        </summary>
        <p>{inline(text)}</p>
      </details>
    );
  }
  if (type === 'flow') return <TypingFlow />;
  if (type === 'hdd') {
    return (
      <>
        <Suspense fallback={<PageLoading />}>
          <HddModel />
        </Suspense>
        <ExplorerCard device="hdd" />
      </>
    );
  }
  if (type === 'model' && text.trim() === 'แป้นพิมพ์และเมาส์') {
    return (
      <>
        <ExplorerCard device="mouse" />
        <ExplorerCard device="keyboard" />
      </>
    );
  }
  if (type === 'model' && text.trim() === 'ชั้นจอ LCD และไฟส่องหลัง') {
    return <ExplorerCard device="monitor" />;
  }
  if (type === 'model' && text.trim() === 'หน่วยประมวลผลกลาง') {
    return <ExplorerCard device="cpu" />;
  }
  if (type === 'model' && text.trim() === 'แผงวงจรหลัก สล็อตและพอร์ต') {
    return <ExplorerCard device="board" />;
  }
  if (type === 'model' && text.trim() === 'แผง RAM และรอยบาก') {
    return <ExplorerCard device="ram" />;
  }
  if (type === 'model' && text.trim() === 'SSD และขั้วต่อ') {
    return <ExplorerCard device="ssd" />;
  }
  if (type === 'model' && text.trim() === 'การ์ดแสดงผลและพอร์ต') {
    return <ExplorerCard device="gpu" />;
  }
  if (type === 'model') {
    const device = extraCards[text.trim()];
    return (
      <>
        {/* ตำแหน่งที่ทีมพัฒนายังไม่ได้ใส่โมเดล เห็นเฉพาะครู */}
        {showPlaceholders && (
          <p className="model-slot">
            <Box size={18} aria-hidden /> <strong>{text}</strong> <small>พื้นที่สำหรับโมเดล 3D</small>
          </p>
        )}
        {device && <ExplorerCard device={device} />}
      </>
    );
  }
  return <p>{inline(text)}</p>;
}

function LessonTable({ rows }) {
  const [head, ...body] = rows;
  return (
    <div className="lesson-table">
      <table>
        <thead>
          <tr>
            {head.map((cell, i) => (
              <th key={i} scope="col">
                {inline(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((cells, i) => (
            <tr key={i}>
              {cells.map((cell, j) =>
                j ? (
                  <td key={j} data-label={head[j]}>
                    {inline(cell)}
                  </td>
                ) : (
                  <th key={j} scope="row">
                    {inline(cell)}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
