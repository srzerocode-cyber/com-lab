// วาดตัวละครพิกเซลลง canvas ขนาด 36 x 42 ใช้ทั้งหน้าแต่งตัวและในเกม
// worn คือชื่อไอเทมที่สวมอยู่ (ช่อง asset_ref ในตาราง clothing) เพิ่มไอเทมใหม่ให้วาดเพิ่มท้ายไฟล์นี้
import { HAIR_COLORS, PANTS_COLORS, SHIRT_COLORS, SHOE_COLORS, withDefaults } from './avatarOptions';

const CAPE_COLORS = { 'cape-dusk': '#8056d8', 'cape-hero': '#e14d65' };

export function drawAvatar(look, worn = []) {
  const outfit = withDefaults(look);
  const canvas = document.createElement('canvas');
  canvas.width = 36;
  canvas.height = 42;
  const ctx = canvas.getContext('2d');
  const ink = '#24213c',
    skin = '#ffca96',
    warm = '#e48d6b',
    light = '#ffdea9';
  // สีเสื้อผ้าและผมที่เลือก
  const shirt = SHIRT_COLORS[outfit.shirtColor].color;
  const pants = PANTS_COLORS[outfit.pantsColor].color;
  const shoes = SHOE_COLORS[outfit.shoeColor].color;
  const hair = HAIR_COLORS[outfit.hairColor].color;
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function shade(x, y, w, h) {
    rect(x, y, w, h, '#271b3d42');
  }
  function highlight(x, y, w, h) {
    rect(x, y, w, h, '#fff9da55');
  }
  const cape = CAPE_COLORS[worn.find((ref) => ref in CAPE_COLORS)];
  if (cape) {
    rect(7, 18, 22, 17, ink);
    rect(5, 28, 25, 9, ink);
    rect(7, 36, 21, 3, ink);
    rect(8, 19, 20, 17, cape);
    rect(6, 29, 23, 7, cape);
    rect(8, 36, 19, 2, cape);
    shade(10, 24, 2, 12);
    shade(25, 23, 2, 12);
    rect(8, 36, 19, 1, '#efb85d');
  }
  // ขาและรองเท้าอยู่หลังลำตัว
  const shorts = outfit.pantsStyle === 1,
    joggers = outfit.pantsStyle === 3;
  for (const x of [11, 19]) {
    rect(x, 27, 7, 12, ink);
    rect(x + 1, 28, 5, 10, shorts ? skin : pants);
    rect(x + 1, 28, 5, shorts ? 4 : 8, pants);
    shade(x + 4, 29, 2, shorts ? 3 : 7);
    if (outfit.pantsStyle === 2) {
      rect(x, 30, 3, 4, ink);
      rect(x, 30, 2, 3, pants);
      highlight(x, 30, 2, 1);
    }
    if (joggers) rect(x + 1, 35, 5, 2, ink);
    const shoeTop = [36, 33, 37, 35][outfit.shoeStyle];
    const toe = x + (x === 11 ? -1 : 0);
    rect(x, shoeTop, 7, 40 - shoeTop, ink);
    rect(toe, 37, 8, 4, ink);
    rect(x + 1, shoeTop + 1, 5, 39 - shoeTop, shoes);
    rect(toe + 1, 38, 6, 2, shoes);
    rect(toe + 1, 39, 6, 1, ['#f9f2da', '#977b74', '#574160', '#f9f2da'][outfit.shoeStyle]);
    if (outfit.shoeStyle !== 2) highlight(x + 1, shoeTop + 2, 3, 1);
  }
  const sleeves = outfit.shirtStyle === 1 || outfit.shirtStyle === 2;
  for (const x of [7, 24]) {
    rect(x, 20, 5, 10, ink);
    rect(x + 1, 21, 3, 8, skin);
    rect(x + 1, 21, 3, sleeves ? 6 : 3, shirt);
    shade(x + 3, 22, 1, sleeves ? 5 : 2);
  }
  rect(11, 18, 14, 11, ink);
  rect(12, 19, 12, 9, shirt);
  shade(22, 20, 2, 8);
  highlight(12, 20, 2, 6);
  rect(16, 17, 4, 4, warm);
  if (outfit.shirtStyle === 0) {
    highlight(14, 21, 3, 1);
    highlight(14, 22, 2, 1);
  }
  if (outfit.shirtStyle === 1) {
    shade(14, 19, 8, 3);
    rect(15, 22, 1, 3, '#f6eeeb');
    rect(20, 22, 1, 3, '#f6eeeb');
    shade(15, 26, 6, 2);
  }
  if (outfit.shirtStyle === 2) {
    rect(16, 21, 4, 7, '#d7eff1');
    shade(14, 24, 2, 1);
    shade(20, 24, 2, 1);
  }
  if (outfit.shirtStyle === 3) {
    rect(14, 20, 3, 2, '#d9e8fd');
    rect(19, 20, 3, 2, '#d9e8fd');
    rect(17, 21, 2, 4, '#617394');
  }
  // ผม ใบหน้า และสีหน้า
  if (outfit.hairStyle === 2) {
    rect(8, 7, 20, 13, ink);
    rect(9, 7, 18, 12, hair);
  }
  if (outfit.hairStyle === 3) {
    rect(16, 0, 6, 6, ink);
    rect(17, 1, 4, 4, hair);
    highlight(17, 1, 2, 1);
  }
  rect(10, 5, 16, 13, ink);
  rect(11, 3, 14, 14, ink);
  rect(12, 17, 12, 2, ink);
  rect(11, 8, 14, 7, skin);
  rect(12, 6, 12, 11, skin);
  rect(13, 17, 10, 1, warm);
  rect(10, 11, 2, 4, warm);
  rect(24, 11, 2, 4, warm);
  rect(12, 10, 2, 3, light);
  rect(11, 6, 14, 3, hair);
  rect(12, 4, 12, 3, hair);
  if (outfit.hairStyle === 0) {
    rect(11, 8, 3, 4, hair);
    rect(14, 8, 3, 2, hair);
    rect(21, 8, 4, 3, hair);
  }
  if (outfit.hairStyle === 1) {
    for (const x of [12, 16, 20]) {
      rect(x, 2, 3, 3, ink);
      rect(x, 3, 2, 4, hair);
    }
    rect(11, 8, 2, 3, hair);
    rect(24, 8, 1, 3, hair);
  }
  if (outfit.hairStyle === 2) {
    rect(10, 8, 3, 8, hair);
    rect(23, 8, 3, 8, hair);
    rect(13, 8, 4, 2, hair);
    rect(18, 8, 5, 1, hair);
  }
  if (outfit.hairStyle === 3) {
    rect(11, 8, 2, 3, hair);
    rect(23, 8, 2, 3, hair);
    highlight(20, 4, 3, 1);
  }
  if (outfit.hairStyle === 4) {
    rect(11, 8, 14, 2, hair);
    rect(12, 10, 3, 1, hair);
    rect(21, 10, 4, 1, hair);
  }
  highlight(13, 5, 6, 1);
  highlight(13, 6, 3, 1);
  rect(12, 14, 2, 1, '#ee9a83');
  rect(22, 14, 2, 1, '#ee9a83');
  for (const x of [14, 21]) {
    rect(x, 12, 2, outfit.face === 3 ? 3 : 2, ink);
    if (outfit.face === 1) {
      rect(x, 13, 2, 1, skin);
      rect(x + 1, 11, 1, 1, ink);
    }
    if (outfit.face === 2) rect(x + (x === 14 ? -1 : 0), 11, 2, 1, ink);
    if (outfit.face === 4 && x === 21) {
      rect(x, 12, 2, 2, skin);
      rect(x - 1, 13, 3, 1, ink);
    }
  }
  rect(17, 15, 3, outfit.face === 1 || outfit.face === 3 ? 2 : 1, '#993d49');
  if (outfit.face === 0 || outfit.face === 4) {
    rect(16, 14, 1, 1, '#993d49');
    rect(20, 14, 1, 1, '#993d49');
  }
  if (worn.includes('visor')) {
    rect(11, 11, 14, 4, ink);
    rect(12, 12, 12, 2, '#49dce0');
    rect(15, 12, 1, 2, '#cffcf6');
    rect(22, 12, 1, 2, '#cffcf6');
  }
  if (worn.includes('wrench')) {
    rect(28, 23, 4, 8, ink);
    rect(29, 24, 2, 6, '#a8bac9');
    rect(27, 19, 6, 5, ink);
    rect(28, 19, 4, 4, '#c0d0dd');
    rect(29, 18, 2, 3, ink);
    rect(29, 18, 2, 2, '#9aafc4');
  }
  if (worn.includes('sword')) {
    rect(28, 23, 4, 8, ink);
    rect(29, 24, 2, 6, '#e0a257');
    rect(26, 24, 8, 2, ink);
    rect(27, 24, 6, 1, '#ffdc74');
    rect(28, 14, 4, 10, ink);
    rect(29, 13, 2, 2, ink);
    rect(29, 15, 2, 9, '#57cee9');
    rect(29, 15, 1, 7, '#d6f8ff');
  }
  return canvas;
}

// ตัดเฉพาะศีรษะ ใช้เป็นรูปผู้ใช้
export function drawPortrait(look, worn) {
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  canvas.getContext('2d').drawImage(drawAvatar(look, worn), 6, 0, 24, 24, 0, 2, 24, 24);
  return canvas;
}
