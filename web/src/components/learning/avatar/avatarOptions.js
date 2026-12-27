// ตัวเลือกแต่งอวตาร ค่าที่บันทึกลงฐานข้อมูลคือลำดับของตัวเลือก จึงให้เพิ่มต่อท้าย ห้ามสลับลำดับเดิม
import { Footprints, Layers, Shirt, Smile } from 'lucide-react';

const color = (name, value) => ({ name, color: value });
const style = (name) => ({ name });

export const SHIRT_COLORS = [
  color('น้ำเงิน', '#3273fb'),
  color('เขียว', '#11a879'),
  color('ม่วง', '#8653db'),
  color('แดง', '#e95254'),
  color('ทอง', '#ffa11a'),
  color('ขาว', '#eaeef8'),
  color('ดำ', '#394059'),
  color('ชมพู', '#ef80a6'),
];
export const HAIR_COLORS = [
  color('น้ำตาลเข้ม', '#382534'),
  color('น้ำตาลอ่อน', '#8a5136'),
  color('ดำอมฟ้า', '#292e59'),
  color('บลอนด์', '#df9841'),
  color('เงิน', '#a9b5cc'),
  color('ชมพู', '#d94b93'),
  color('ฟ้า', '#3388d0'),
];
export const PANTS_COLORS = [
  color('กรมท่า', '#394762'),
  color('ดำ', '#282b41'),
  color('ยีนส์', '#4c77bb'),
  color('เบจ', '#bb9569'),
  color('เขียว', '#5a8e63'),
  color('ขาว', '#dde5ee'),
];
export const SHOE_COLORS = [
  color('กรมท่า', '#364669'),
  color('ขาว', '#e3edf5'),
  color('น้ำตาล', '#996040'),
  color('แดง', '#ef6b69'),
  color('ดำ', '#272936'),
  color('ม่วง', '#8863d8'),
];

// หมวดในตู้เสื้อผ้าที่เปลี่ยนได้ฟรี
export const LOOK_GROUPS = [
  {
    id: 'face',
    label: 'ใบหน้าและผม',
    icon: Smile,
    fields: [
      { key: 'face', label: 'สีหน้า', options: ['ยิ้ม', 'ร่าเริง', 'มุ่งมั่น', 'ตกใจ', 'ขยิบตา'].map(style) },
      {
        key: 'hairStyle',
        label: 'ทรงผม',
        options: ['แสกข้าง', 'สั้นตั้ง', 'บ๊อบ', 'มัดจุก', 'หน้าม้า'].map(style),
      },
      { key: 'hairColor', label: 'สีผม', options: HAIR_COLORS },
    ],
  },
  {
    id: 'shirt',
    label: 'เสื้อ',
    icon: Shirt,
    fields: [
      { key: 'shirtStyle', label: 'แบบเสื้อ', options: ['เสื้อยืด', 'ฮู้ดดี้', 'แจ็กเก็ต', 'เสื้อโปโล'].map(style) },
      { key: 'shirtColor', label: 'สีเสื้อ', options: SHIRT_COLORS },
    ],
  },
  {
    id: 'pants',
    label: 'กางเกง',
    icon: Layers,
    fields: [
      { key: 'pantsStyle', label: 'แบบกางเกง', options: ['ขายาว', 'ขาสั้น', 'คาร์โก้', 'จ็อกเกอร์'].map(style) },
      { key: 'pantsColor', label: 'สีกางเกง', options: PANTS_COLORS },
    ],
  },
  {
    id: 'shoes',
    label: 'รองเท้า',
    icon: Footprints,
    fields: [
      {
        key: 'shoeStyle',
        label: 'แบบรองเท้า',
        options: ['สนีกเกอร์', 'บูต', 'รองเท้าหนัง', 'รองเท้าหุ้มข้อ'].map(style),
      },
      { key: 'shoeColor', label: 'สีรองเท้า', options: SHOE_COLORS },
    ],
  },
];
const FIELDS = LOOK_GROUPS.flatMap((group) => group.fields);

// ชุดสำเร็จที่ปลดล็อกด้วยแต้ม ชื่อต้องตรงกับ asset_ref ในตาราง clothing
export const SET_LOOKS = {
  'set-technician': {
    shirtStyle: 2,
    shirtColor: 1,
    pantsStyle: 2,
    pantsColor: 2,
    shoeStyle: 1,
    shoeColor: 2,
  },
  'set-mage': { shirtStyle: 1, shirtColor: 2, pantsStyle: 3, pantsColor: 1, shoeStyle: 3, shoeColor: 5 },
  'set-explorer': { shirtStyle: 3, shirtColor: 3, pantsStyle: 1, pantsColor: 3, shoeStyle: 0, shoeColor: 2 },
  'set-knight': { shirtStyle: 2, shirtColor: 4, pantsStyle: 2, pantsColor: 1, shoeStyle: 1, shoeColor: 3 },
};
export const isSet = (item) => item.asset_ref in SET_LOOKS;

// เติมค่าเริ่มต้นและตัดค่าที่ไม่รู้จัก
export const withDefaults = (look = {}) =>
  Object.fromEntries(FIELDS.map(({ key, options }) => [key, options[look[key]] ? look[key] : 0]));
