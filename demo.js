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
  assignments: [{id:1,teacher_email:"teacher@example.com",class_id:1,subject_id:1}],
  activity_log: [{id:1,at:"2026-01-01T09:00:00Z",user_email:"head@example.com",action:"INSERT",table_name:"students",new_data:{name:"Sample Student A"}}]
};
