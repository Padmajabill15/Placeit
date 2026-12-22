// Adds what the student portal needs to an existing database. It only adds columns, tables and
// status values, never removes data, and every step can safely run again.
const VERSION = 1;

const columns = [
  ['company', 'website', 'VARCHAR(500) NULL'],
  ['student', 'cgpa_status', "ENUM('Unverified','Verified') NOT NULL DEFAULT 'Unverified'"],
  ['student', 'skills', 'VARCHAR(300) NULL'],
  ['student', 'resume_link', 'VARCHAR(500) NULL'],
  ['internship', 'eligibility_cgpa', 'DECIMAL(4,2) NULL'],
  ['internship', 'skills', 'VARCHAR(300) NULL'],
  ['internship', 'description', 'VARCHAR(2000) NULL'],
  ['internship', 'apply_link', 'VARCHAR(500) NULL'],
  ['placement_drive', 'apply_by', 'DATE NULL'],
  ['placement_drive', 'skills', 'VARCHAR(300) NULL'],
  ['placement_drive', 'description', 'VARCHAR(2000) NULL'],
  ['placement_drive', 'apply_link', 'VARCHAR(500) NULL'],
  ['registers_for', 'status', "ENUM('Registered','Shortlisted','Interview','Selected','Rejected') NOT NULL DEFAULT 'Registered'"],
];

const statements = [
  "ALTER TABLE internship_application MODIFY status ENUM('Pending','Shortlisted','Interview','Accepted','Rejected') NOT NULL DEFAULT 'Pending'",
  // Login details live apart from `student`, so no query on students can ever return them
  `CREATE TABLE IF NOT EXISTS student_account (
    student_id INT PRIMARY KEY, password_hash VARCHAR(255) NULL, code_hash CHAR(64) NULL, code_expires BIGINT NULL,
    FOREIGN KEY (student_id) REFERENCES student(student_id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS student_session (
    token_hash CHAR(64) PRIMARY KEY, student_id INT NOT NULL, expires_at BIGINT NOT NULL,
    FOREIGN KEY (student_id) REFERENCES student(student_id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS interview (
    interview_id INT AUTO_INCREMENT PRIMARY KEY, student_id INT NOT NULL, internship_id INT NULL, drive_id INT NULL,
    round_name VARCHAR(100) NOT NULL, interview_date DATE NOT NULL, interview_time TIME NOT NULL,
    mode ENUM('Online','In person') NOT NULL, place VARCHAR(500) NOT NULL,
    result ENUM('Scheduled','Passed','Failed','Cancelled') NOT NULL DEFAULT 'Scheduled', note VARCHAR(500) NULL,
    FOREIGN KEY (student_id) REFERENCES student(student_id) ON DELETE CASCADE,
    FOREIGN KEY (internship_id) REFERENCES internship(internship_id) ON DELETE CASCADE,
    FOREIGN KEY (drive_id) REFERENCES placement_drive(drive_id) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS announcement (
    announcement_id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(150) NOT NULL, message VARCHAR(2000) NOT NULL,
    link VARCHAR(500) NULL, posted_on DATE NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS notification (
    notification_id INT AUTO_INCREMENT PRIMARY KEY, student_id INT NOT NULL, title VARCHAR(150) NOT NULL,
    message VARCHAR(500) NOT NULL, link VARCHAR(200) NULL, is_read TINYINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY (student_id, is_read),
    FOREIGN KEY (student_id) REFERENCES student(student_id) ON DELETE CASCADE)`,
];

// createTables: makes the original tables if this is a new, empty database
export async function migrate(c, createTables) {
  await c.query('CREATE TABLE IF NOT EXISTS schema_version (version INT PRIMARY KEY)');
  const current = async () => (await c.query('SELECT COALESCE(MAX(version),0) v FROM schema_version'))[0][0].v;
  if (await current() >= VERSION) return;
  // Several server instances can start together: only one may change the tables
  const [[lock]] = await c.query("SELECT GET_LOCK('placeit_migrate', 20) ok");
  if (!lock.ok) throw Object.assign(new Error('The database is being updated – please try again in a moment'), { status: 503 });
  try {
    if (await current() >= VERSION) return;
    await createTables();
    for (const [table, column, type] of columns) {
      const [found] = await c.query('SHOW COLUMNS FROM ?? LIKE ?', [table, column]);
      if (!found.length) await c.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
    for (const s of statements) await c.query(s);
    await c.query('INSERT INTO schema_version VALUES (?)', [VERSION]);
    console.log('✅ Database updated for the student portal');
  } finally { await c.query("SELECT RELEASE_LOCK('placeit_migrate')"); }
}
