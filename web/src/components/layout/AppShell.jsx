// โครงหน้าหลังเข้าสู่ระบบ: เมนูซ้าย แถบบน และเนื้อหา
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import { MENU, ROLE_NAME } from '@/app/menu';
import Logo from '@/components/layout/Logo';
import AvatarFigure from '@/components/learning/avatar/AvatarFigure';
import UserPhoto from '@/components/ui/UserPhoto';
import { formatNumber } from '@/lib/format';
import { getWardrobe } from '@/services/rewards';

export default function AppShell() {
  const { account, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const main = useRef(null);
  const role = account.account_type;
  const home = `/${role}`;
  const wardrobe = usePlayer(role === 'student', pathname);

  // ชื่อหน้าบนแถบบนคือเมนูที่ตรงกับที่อยู่ปัจจุบัน
  const items = MENU[role].flatMap((group) => group.items);
  const title = items.findLast((item) =>
    item.end ? pathname === item.to : pathname.startsWith(item.to),
  )?.label;

  // เปลี่ยนหน้าแล้วปิดเมนูมือถือและเลื่อนขึ้นบน
  useEffect(() => {
    setMenuOpen(false);
    main.current?.scrollTo(0, 0);
  }, [pathname]);

  const leave = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="shell">
      <button type="button" className="skip-link" onClick={() => main.current.focus()}>
        ข้ามไปเนื้อหา
      </button>

      <aside className={`rail ${menuOpen ? 'rail--open' : ''}`}>
        <Link to={home} className="rail__brand" aria-label="COM-LAB หน้าหลัก">
          <Logo />
        </Link>
        <nav className="rail__nav" aria-label="เมนูหลัก">
          {MENU[role].map(({ group, items: links }) => (
            <section key={group}>
              <h2>{group}</h2>
              {links.map(({ to, label, icon: Icon, end }) => (
                <NavLink key={to} to={to} end={end} className="rail__link">
                  <Icon size={20} strokeWidth={1.85} aria-hidden />
                  <span>{label}</span>
                </NavLink>
              ))}
            </section>
          ))}
        </nav>
        <footer>
          <button type="button" className="rail__link" onClick={leave}>
            <LogOut size={20} strokeWidth={1.85} aria-hidden /> ออกจากระบบ
          </button>
        </footer>
      </aside>
      {menuOpen && <div className="rail-shade" onClick={() => setMenuOpen(false)} />}

      <header className="topbar">
        <button
          type="button"
          className="icon-button topbar__menu"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? 'ปิดเมนู' : 'เปิดเมนู'}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <span className="topbar__title">{title ?? 'COM-LAB'}</span>
        {wardrobe && (
          <Link to="/student/points" className="points-chip">
            <span aria-hidden>★</span> {formatNumber(wardrobe.points)} แต้ม
          </Link>
        )}
        <Link to={role === 'admin' ? home : `${home}/profile`} className="identity">
          {wardrobe ? (
            <AvatarFigure look={wardrobe.look} worn={wardrobe.worn} size={42} portrait />
          ) : (
            <UserPhoto
              name={account.display_name}
              path={role === 'student' ? null : account.cover_ref}
              size={42}
            />
          )}
          <span className="identity__name">
            <strong>{account.display_name}</strong>
            <small>{ROLE_NAME[role]}</small>
          </span>
        </Link>
      </header>

      <main id="content" ref={main} className="content" tabIndex={-1}>
        <div className="content__inner">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

// แต้มและอวตารบนแถบบน อ่านใหม่เมื่อเปลี่ยนหน้า หรือเมื่อหน้าอื่นแจ้งว่าแต้มเปลี่ยน
function usePlayer(isStudent, pathname) {
  const [wardrobe, setWardrobe] = useState(null);
  useEffect(() => {
    if (!isStudent) return undefined;
    let active = true;
    const load = () =>
      getWardrobe()
        .then((data) => active && setWardrobe(data))
        .catch(() => {}); // แถบบนไม่ใช่ข้อมูลหลัก ถ้าอ่านไม่ได้ให้ซ่อนไว้
    load();
    window.addEventListener('comlab:player', load);
    return () => {
      active = false;
      window.removeEventListener('comlab:player', load);
    };
  }, [isStudent, pathname]);
  return wardrobe;
}
