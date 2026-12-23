-- TQC only: the accountant may read parents' numbers (to send fee receipts). Only the Head Admin can change them.
-- Safe to run again. Do not run this on Darul Furqan.
drop policy if exists contacts_accountant_read on public.student_contacts;
create policy contacts_accountant_read on public.student_contacts for select to authenticated using (public.my_role() = 'accountant');
