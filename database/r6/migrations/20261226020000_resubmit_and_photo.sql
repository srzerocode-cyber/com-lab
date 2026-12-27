-- COMLAB 17: ส่งงานซ้ำก่อนครบกำหนด เลือกรับงานส่งช้า และรูปโปรไฟล์เฉพาะครู
-- รันซ้ำได้ ไม่ลบข้อมูลเดิม งานเดิมยังรับส่งช้าเหมือนก่อน

-- ---------- 1. ครูเลือกได้ว่ารับงานส่งช้าหรือไม่ ----------
alter table assignment.assignment add column if not exists allow_late boolean not null default true;
grant insert (allow_late), update (allow_late) on assignment.assignment to authenticated;

create or replace view api.assignment with (security_invoker = true) as
  select id, teacher_id, classroom_id, title, detail, max_score, due_at, state, created_at, updated_at, allow_late
  from assignment.assignment;
grant insert (allow_late), update (allow_late) on api.assignment to authenticated;

-- ---------- 2. ส่งงานและส่งซ้ำ ----------
-- ก่อนครบกำหนด: ส่งและส่งใหม่ได้เรื่อย ๆ จนกว่าครูจะตรวจ
-- หลังครบกำหนด: ส่งครั้งแรกได้เฉพาะงานที่รับส่งช้า และส่งใหม่ไม่ได้
create or replace function private.submit_work(p_assignment_id bigint, p_work_ref text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_me bigint := private.need_role('student'); v_e bigint; v_due timestamptz; v_late boolean;
  v_work assignment.student_work; v_id bigint;
begin
  select e.id, a.due_at, a.allow_late into v_e, v_due, v_late from assignment.assignment a
  join classroom.enrollment e on e.classroom_id = a.classroom_id
  join classroom.classroom c on c.id = a.classroom_id and c.state = 'active'
  where a.id = p_assignment_id and a.state = 'open' and e.student_id = v_me and e.left_at is null;
  if v_e is null then raise exception 'งานนี้ไม่เปิดรับ' using errcode = '42501'; end if;
  if p_work_ref is null or p_work_ref not like p_assignment_id || '/' || v_e || '/%' then
    raise exception 'ตำแหน่งไฟล์งานไม่ถูกต้อง' using errcode = '22023';
  end if;

  select * into v_work from assignment.student_work w
    where w.assignment_id = p_assignment_id and w.enrollment_id = v_e for update;
  if v_work.id is null then
    if now() > v_due and not v_late then
      raise exception 'เลยกำหนดแล้ว งานนี้ไม่รับส่งช้า' using errcode = '23514';
    end if;
    insert into assignment.student_work (assignment_id, enrollment_id, work_ref)
    values (p_assignment_id, v_e, p_work_ref)
    on conflict (assignment_id, enrollment_id) do nothing returning id into v_id;
    if v_id is null then raise exception 'มีการส่งงานนี้พร้อมกัน ลองใหม่อีกครั้ง' using errcode = '23505'; end if;
    return v_id;
  end if;

  if v_work.work_ref = p_work_ref then return v_work.id; end if; -- คำขอเดิมส่งซ้ำ
  if v_work.state = 'reviewed' then raise exception 'ครูตรวจแล้ว ส่งใหม่ไม่ได้' using errcode = '23514'; end if;
  if now() > v_due then raise exception 'ครบกำหนดแล้ว ส่งใหม่ไม่ได้' using errcode = '23514'; end if;
  update assignment.student_work set work_ref = p_work_ref, submitted_at = now() where id = v_work.id;
  return v_work.id;
end $$;

-- อัปโหลดไฟล์ได้เฉพาะตอนที่ส่งงานได้
create or replace function private.can_upload_work(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from assignment.assignment a
    join classroom.classroom c on c.id = a.classroom_id and c.state = 'active'
    join classroom.enrollment e on e.classroom_id = a.classroom_id
    left join assignment.student_work w on w.assignment_id = a.id and w.enrollment_id = e.id
    where a.id = private.path_id(p_name, 1) and e.id = private.path_id(p_name, 2) and a.state = 'open'
      and e.student_id = private.current_account_id() and e.left_at is null
      and case when w.id is null then a.allow_late or now() <= a.due_at
               else w.state = 'submitted' and now() <= a.due_at end)
$$;

-- ลบได้เฉพาะไฟล์เก่าของตัวเองที่ถูกแทนแล้ว ไฟล์ที่ส่งอยู่ลบไม่ได้
create or replace function private.can_remove_work(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.path_id(p_name, 2) in (select private.own_enrollment_ids())
    and not exists (select 1 from assignment.student_work w where w.work_ref = p_name)
$$;
grant execute on function private.can_remove_work(text) to authenticated;
drop policy if exists work_file_remove on storage.objects;
create policy work_file_remove on storage.objects for delete to authenticated
  using (bucket_id = 'student-work' and private.can_remove_work(name));

-- ---------- 3. รูปโปรไฟล์: ครูเปลี่ยนและลบได้ นักเรียนใช้อวตารเท่านั้น ----------
create or replace function private.block_student_photo() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.account_type = 'student' and new.cover_ref is not null and new.cover_ref is distinct from old.cover_ref then
    raise exception 'นักเรียนใช้อวตารแทนรูปโปรไฟล์' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists account_student_photo on identity.account;
create trigger account_student_photo before update of cover_ref on identity.account
  for each row execute function private.block_student_photo();

drop policy if exists profile_cover_add on storage.objects;
create policy profile_cover_add on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-covers' and private.path_id(name, 1) = (select private.current_account_id())
    and (select private.current_account_type()) = 'teacher');

-- ให้ API เห็นช่องใหม่ทันที
notify pgrst, 'reload schema';
