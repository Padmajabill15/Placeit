// Single source of truth for every entity: drives API, validation and the React UI.
// public: true = visitors can read it without logging in. Everything else is admin only.
// private: true on a field of a public entity = only the admin gets that field.
// adminOnly: true = a student cannot set the field when registering. hide: true = form only, not in the table.
// labelSql: "$" is replaced with the table alias.
const today = { type: 'date' };
export const schema = {
  department: {
    title: 'Departments', icon: 'layers', pk: ['dept_id'], labelSql: '$.dept_name',
    fields: [{ name: 'dept_name', label: 'Department Name', type: 'text', required: true, min: 2, max: 100, pattern: "^[A-Za-z &.-]+$", patternMsg: 'Only letters, spaces, & . - allowed' }],
  },
  coordinator: {
    title: 'Coordinators', icon: 'user-check', pk: ['coordinator_id'], labelSql: '$.name',
    fields: [
      { name: 'name', label: 'Full Name', type: 'text', required: true, min: 3, max: 100, pattern: "^[A-Za-z .]+$", patternMsg: 'Only letters, spaces and dots allowed' },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'dept_id', label: 'Department', type: 'ref', ref: 'department', required: true },
      { name: 'head_id', label: 'Reports To (Head)', type: 'ref', ref: 'coordinator' },
    ],
  },
  company: {
    title: 'Companies', public: true, icon: 'briefcase', pk: ['company_id'], labelSql: '$.company_name',
    fields: [
      { name: 'company_name', label: 'Company Name', type: 'text', required: true, min: 2, max: 120 },
      { name: 'location', label: 'Location', type: 'text', required: true, min: 2, max: 100, pattern: "^[A-Za-z ,.-]+$", patternMsg: 'Enter a valid city/location' },
      { name: 'contact_email', label: 'Contact Email', type: 'email', required: true },
      { name: 'website', label: 'Website', type: 'url' },
    ],
  },
  student: {
    title: 'Students', icon: 'users', pk: ['student_id'], labelSql: "CONCAT($.first_name,' ',$.last_name)",
    extraSelect: ['TIMESTAMPDIFF(YEAR,t.dob,CURDATE()) AS age', '(SELECT GROUP_CONCAT(phone) FROM student_phone p WHERE p.student_id=t.student_id) AS phones'],
    extraCols: [{ name: 'age', label: 'Age' }],
    fields: [
      { name: 'first_name', label: 'First Name', type: 'text', required: true, min: 2, max: 50, pattern: '^[A-Za-z]+$', patternMsg: 'Only letters allowed' },
      { name: 'last_name', label: 'Last Name', type: 'text', required: true, min: 1, max: 50, pattern: '^[A-Za-z]+$', patternMsg: 'Only letters allowed' },
      { name: 'dob', label: 'Date of Birth', type: 'date', required: true, minAge: 17, maxAge: 40 },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'cgpa', label: 'CGPA', type: 'number', required: true, min: 0, max: 10, step: 0.01 },
      { name: 'dept_id', label: 'Department', type: 'ref', ref: 'department', required: true },
      { name: 'phones', label: 'Phone(s) – comma separated', type: 'phones', required: true },
      { name: 'skills', label: 'Skills', type: 'text', max: 300 },
      { name: 'resume_link', label: 'Resume Link', type: 'url' },
      { name: 'cgpa_status', label: 'CGPA Check', type: 'enum', options: ['Unverified', 'Verified'], required: true, adminOnly: true },
    ],
  },
  internship: {
    title: 'Internships', public: true, icon: 'award', pk: ['internship_id'], labelSql: "CONCAT($.role,' #',$.internship_id)",
    fields: [
      { name: 'role', label: 'Role', type: 'text', required: true, min: 2, max: 100 },
      { name: 'duration_months', label: 'Duration (months)', type: 'number', required: true, min: 1, max: 12, integer: true },
      { name: 'stipend', label: 'Stipend (₹/month)', type: 'number', required: true, min: 0, max: 500000 },
      { name: 'deadline', label: 'Deadline', type: 'date', required: true },
      { name: 'company_id', label: 'Company', type: 'ref', ref: 'company', required: true },
      { name: 'coordinator_id', label: 'Managed By', type: 'ref', ref: 'coordinator', required: true, private: true },
      { name: 'eligibility_cgpa', label: 'Eligibility CGPA', type: 'number', min: 0, max: 10, step: 0.01 },
      { name: 'skills', label: 'Skills Needed', type: 'text', max: 300 },
      { name: 'description', label: 'Description', type: 'textarea', max: 2000, hide: true },
      { name: 'apply_link', label: 'Company Apply Link', type: 'url', private: true },
    ],
  },
  internship_application: {
    title: 'Applications', icon: 'file-text', pk: ['application_id'], labelSql: "CONCAT('APP-',$.application_id)",
    fields: [
      { name: 'student_id', label: 'Student', type: 'ref', ref: 'student', required: true },
      { name: 'internship_id', label: 'Internship', type: 'ref', ref: 'internship', required: true },
      { name: 'application_date', label: 'Application Date', type: 'date', required: true, past: true },
      { name: 'status', label: 'Status', type: 'enum', options: ['Pending', 'Shortlisted', 'Interview', 'Accepted', 'Rejected'], required: true },
    ],
  },
  internship_record: {
    title: 'Internship Records', icon: 'clipboard', pk: ['internship_id', 'record_no'], autoKeys: ['record_no'], labelSql: "CONCAT($.internship_id,'-',$.record_no)",
    fields: [
      { name: 'internship_id', label: 'Internship', type: 'ref', ref: 'internship', required: true },
      { name: 'student_id', label: 'Student', type: 'ref', ref: 'student', required: true },
      { name: 'start_date', label: 'Start Date', type: 'date', required: true },
      { name: 'end_date', label: 'End Date', type: 'date', required: true, after: 'start_date' },
      { name: 'performance', label: 'Performance', type: 'enum', options: ['Excellent', 'Good', 'Average', 'Poor'], required: true },
      { name: 'completion_status', label: 'Completion Status', type: 'enum', options: ['Ongoing', 'Completed', 'Dropped'], required: true },
    ],
  },
  placement_drive: {
    title: 'Placement Drives', public: true, icon: 'target', pk: ['drive_id'], labelSql: "CONCAT($.job_role,' #',$.drive_id)",
    fields: [
      { name: 'company_id', label: 'Company', type: 'ref', ref: 'company', required: true },
      { name: 'job_role', label: 'Job Role', type: 'text', required: true, min: 2, max: 100 },
      { name: 'package_lpa', label: 'Package (LPA)', type: 'number', required: true, min: 0.5, max: 100 },
      { name: 'drive_date', label: 'Drive Date', type: 'date', required: true },
      { name: 'eligibility_cgpa', label: 'Eligibility CGPA', type: 'number', required: true, min: 0, max: 10, step: 0.01 },
      { name: 'apply_by', label: 'Apply By', type: 'date' },
      { name: 'skills', label: 'Skills Needed', type: 'text', max: 300 },
      { name: 'description', label: 'Description', type: 'textarea', max: 2000, hide: true },
      { name: 'apply_link', label: 'Company Apply Link', type: 'url', private: true },
    ],
  },
  registers_for: {
    title: 'Drive Registrations', icon: 'check-square', pk: ['student_id', 'drive_id'], labelSql: "CONCAT($.student_id,'-',$.drive_id)",
    fields: [
      { name: 'student_id', label: 'Student', type: 'ref', ref: 'student', required: true },
      { name: 'drive_id', label: 'Placement Drive', type: 'ref', ref: 'placement_drive', required: true },
      { name: 'coordinator_id', label: 'Coordinator', type: 'ref', ref: 'coordinator', required: true },
      { name: 'registration_date', label: 'Registration Date', type: 'date', required: true, past: true },
      { name: 'status', label: 'Status', type: 'enum', options: ['Registered', 'Shortlisted', 'Interview', 'Selected', 'Rejected'], required: true },
    ],
  },
  interview: {
    title: 'Interviews', icon: 'calendar', pk: ['interview_id'], labelSql: "CONCAT('INT-',$.interview_id)",
    fields: [
      { name: 'student_id', label: 'Student', type: 'ref', ref: 'student', required: true },
      { name: 'internship_id', label: 'Internship', type: 'ref', ref: 'internship' },
      { name: 'drive_id', label: 'Placement Drive', type: 'ref', ref: 'placement_drive' },
      { name: 'round_name', label: 'Round', type: 'text', required: true, min: 2, max: 100 },
      { name: 'interview_date', label: 'Date', type: 'date', required: true },
      { name: 'interview_time', label: 'Time', type: 'time', required: true },
      { name: 'mode', label: 'Mode', type: 'enum', options: ['Online', 'In person'], required: true },
      { name: 'place', label: 'Meeting Link or Venue', type: 'text', required: true, min: 2, max: 500 },
      { name: 'result', label: 'Result', type: 'enum', options: ['Scheduled', 'Passed', 'Failed', 'Cancelled'], required: true },
      { name: 'note', label: 'Note for Student', type: 'textarea', max: 500, hide: true },
    ],
  },
  placement_offer: {
    title: 'Placement Offers', public: true, icon: 'gift', pk: ['offer_id'], labelSql: "CONCAT('OFF-',$.offer_id)",
    extraSelect: ['(SELECT c.company_name FROM placement_drive d JOIN company c ON c.company_id=d.company_id WHERE d.drive_id=t.drive_id) AS company_name'],
    extraCols: [{ name: 'company_name', label: 'Company' }],
    fields: [
      { name: 'drive_id', label: 'Placement Drive', type: 'ref', ref: 'placement_drive', required: true },
      { name: 'student_id', label: 'Student', type: 'ref', ref: 'student', required: true, private: true },
      { name: 'offered_package', label: 'Offered Package (LPA)', type: 'number', required: true, min: 0.5, max: 100 },
      { name: 'offer_date', label: 'Offer Date', type: 'date', required: true },
      { name: 'offer_status', label: 'Offer Status', type: 'enum', options: ['Offered', 'Accepted', 'Declined'], required: true },
    ],
  },
  announcement: {
    title: 'Announcements', icon: 'bell', pk: ['announcement_id'], labelSql: '$.title',
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, min: 3, max: 150 },
      { name: 'message', label: 'Message', type: 'textarea', required: true, min: 3, max: 2000 },
      { name: 'link', label: 'Link', type: 'url' },
      { name: 'posted_on', label: 'Posted On', type: 'date', required: true },
    ],
  },
};
