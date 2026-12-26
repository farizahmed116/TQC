// Invented sample data for guest mode. Nothing here comes from the database.
const DEMO = {
  classes: [{id:1,name:"Class 1",active:true},{id:2,name:"Class 2",active:true}],
  subjects: [{id:1,class_id:1,name:"Quran",active:true},{id:2,class_id:1,name:"Urdu",active:true},{id:3,class_id:2,name:"Math",active:true}],
  students: [
    {id:1,student_no:"DEMO-001",name:"Sample Student A",father_name:"Sample Father A",class_id:1,guardian_phone:"05X XXX XXXX",admission_date:"2026-08-12",active:true},
    {id:2,student_no:"DEMO-002",name:"Sample Student B",father_name:"Sample Father B",class_id:1,guardian_phone:"05X XXX XXXX",admission_date:"2026-08-12",active:true},
    {id:3,student_no:"DEMO-003",name:"Sample Student C",father_name:"Sample Father C",class_id:2,guardian_phone:"05X XXX XXXX",admission_date:"2026-08-12",active:true}
  ],
  allowed_users: [
    {email:"head@example.com",full_name:"Sample Head",role:"head",active:true},
    {email:"teacher@example.com",full_name:"Sample Teacher",role:"teacher",active:true},
    {email:"accountant@example.com",full_name:"Sample Accountant",role:"accountant",active:true}
  ],
  assignments: [{id:1,teacher_email:"teacher@example.com",class_id:1,subject_id:1,start_time:"08:00",end_time:"08:45"}],
  activity_log: [{id:1,at:"2026-01-01T09:00:00Z",user_email:"head@example.com",action:"INSERT",table_name:"students",new_data:{name:"Sample Student A"}}]
};

// Invented donation for guest mode.
DEMO.donations = [{id:1,receipt_no:1,donor_name:"Sample Donor",donor_phone:"",amount:5000,fund:"zakat",purpose:"",method:"cash",ref_no:"",received_on:new Date().toISOString().slice(0,10),received_by:"head@example.com",cancelled:false,cancel_reason:""}];

DEMO.expenses = []; DEMO.staff_attendance = []; DEMO.staff_holidays = []; DEMO.messages = []; DEMO.staff_salaries = []; DEMO.salary_payments = []; DEMO.student_comments = [];

// Invented fees and attendance for guest mode.
(() => {
  const d = new Date(), pad = n => String(n).padStart(2, "0");
  const month = d.getFullYear() + "-" + pad(d.getMonth() + 1);
  const ids = DEMO.students.map(s => s.id);
  DEMO.fee_invoices = ids.map((id, i) => ({ id: i + 1, invoice_no: "DEMO-INV-" + (i + 1), student_id: id, month: month + "-01", title: "", amount: 3000, paid: [3000, 1000, 0][i % 3], due_date: month + "-10", created_at: month + "-01" }));
  DEMO.fee_payments = DEMO.fee_invoices.filter(i => i.paid).map((i, n) => ({ id: n + 1, receipt_no: "DEMO-RCP-" + (n + 1), invoice_id: i.id, amount: i.paid, paid_on: month + "-05", method: "cash", received_by: "accountant@example.com" }));
  DEMO.test_marks = ids.slice(0, 2).map((id, i) => ({ id: i + 1, student_id: id, class_id: 1, subject_id: 1, title: "Sample test", date: month + "-01", total: 20, obtained: [17, 14][i] }));
  DEMO.class_fees = [{ class_id: 1, admission_fee: 5000, tuition_fee: 3000 }, { class_id: 2, admission_fee: 5000, tuition_fee: 3000 }];
  DEMO.student_fees = [];
  DEMO.attendance = [];
  for (let day = 1; day <= d.getDate(); day++) for (const [i, s] of DEMO.students.entries())
    DEMO.attendance.push({ id: DEMO.attendance.length + 1, student_id: s.id, class_id: s.class_id, date: month + "-" + pad(day), status: (day + i) % 7 === 0 ? "absent" : (day + i) % 5 === 0 ? "late" : "present" });
})();
