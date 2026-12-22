-- =====================================================================
--  INTERNSHIP & PLACEMENT MANAGEMENT SYSTEM - DATABASE SCRIPT
--  Run this whole file in MySQL Workbench (Ctrl+Shift+Enter)
--  MySQL 8.0+   |  user: root  |  password: root123
-- =====================================================================

DROP DATABASE IF EXISTS internship_placement_db;
CREATE DATABASE internship_placement_db;
USE internship_placement_db;

-- ---------- DEPARTMENT ----------
CREATE TABLE department (
  dept_id     INT AUTO_INCREMENT PRIMARY KEY,
  dept_name   VARCHAR(100) NOT NULL UNIQUE
);

-- ---------- COORDINATOR (employs: Department 1:N, reports_to: self 1:N) ----------
CREATE TABLE coordinator (
  coordinator_id INT AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(100) NOT NULL,
  email          VARCHAR(120) NOT NULL UNIQUE,
  dept_id        INT NOT NULL,
  head_id        INT NULL,
  FOREIGN KEY (dept_id) REFERENCES department(dept_id) ON UPDATE CASCADE,
  FOREIGN KEY (head_id) REFERENCES coordinator(coordinator_id) ON DELETE SET NULL
);

-- ---------- COMPANY ----------
CREATE TABLE company (
  company_id    INT AUTO_INCREMENT PRIMARY KEY,
  company_name  VARCHAR(120) NOT NULL UNIQUE,
  location      VARCHAR(100) NOT NULL,
  contact_email VARCHAR(120) NOT NULL UNIQUE
);

-- ---------- STUDENT (has: Department 1:N) ----------
-- Student_Name is composite (first_name, last_name); Age is derived (see view)
CREATE TABLE student (
  student_id  INT AUTO_INCREMENT PRIMARY KEY,
  first_name  VARCHAR(50)  NOT NULL,
  last_name   VARCHAR(50)  NOT NULL,
  dob         DATE         NOT NULL,
  email       VARCHAR(120) NOT NULL UNIQUE,
  cgpa        DECIMAL(4,2) NOT NULL CHECK (cgpa BETWEEN 0 AND 10),
  dept_id     INT NOT NULL,
  FOREIGN KEY (dept_id) REFERENCES department(dept_id) ON UPDATE CASCADE
);

-- ---------- STUDENT_PHONE (multivalued attribute) ----------
CREATE TABLE student_phone (
  student_id INT NOT NULL,
  phone      CHAR(10) NOT NULL,
  PRIMARY KEY (student_id, phone),
  FOREIGN KEY (student_id) REFERENCES student(student_id) ON DELETE CASCADE
);

-- ---------- INTERNSHIP (offers: Company 1:N, manages: Coordinator 1:N) ----------
CREATE TABLE internship (
  internship_id   INT AUTO_INCREMENT PRIMARY KEY,
  role            VARCHAR(100) NOT NULL,
  duration_months INT NOT NULL CHECK (duration_months BETWEEN 1 AND 12),
  stipend         DECIMAL(10,2) NOT NULL CHECK (stipend >= 0),
  deadline        DATE NOT NULL,
  company_id      INT NOT NULL,
  coordinator_id  INT NOT NULL,
  FOREIGN KEY (company_id) REFERENCES company(company_id),
  FOREIGN KEY (coordinator_id) REFERENCES coordinator(coordinator_id)
);

-- ---------- INTERNSHIP_APPLICATION (submits / receives) ----------
CREATE TABLE internship_application (
  application_id   INT AUTO_INCREMENT PRIMARY KEY,
  student_id       INT NOT NULL,
  internship_id    INT NOT NULL,
  application_date DATE NOT NULL,
  status           ENUM('Pending','Shortlisted','Accepted','Rejected') NOT NULL DEFAULT 'Pending',
  UNIQUE (student_id, internship_id),
  FOREIGN KEY (student_id) REFERENCES student(student_id),
  FOREIGN KEY (internship_id) REFERENCES internship(internship_id)
);

-- ---------- INTERNSHIP_RECORD (weak entity, PK = internship_id + record_no) ----------
CREATE TABLE internship_record (
  internship_id     INT NOT NULL,
  record_no         INT NOT NULL,
  student_id        INT NOT NULL,
  start_date        DATE NOT NULL,
  end_date          DATE NOT NULL,
  performance       ENUM('Excellent','Good','Average','Poor') NOT NULL,
  completion_status ENUM('Ongoing','Completed','Dropped') NOT NULL DEFAULT 'Ongoing',
  PRIMARY KEY (internship_id, record_no),
  CHECK (end_date >= start_date),
  FOREIGN KEY (internship_id) REFERENCES internship(internship_id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES student(student_id)
);

-- ---------- PLACEMENT_DRIVE (conducts: Company 1:N) ----------
CREATE TABLE placement_drive (
  drive_id         INT AUTO_INCREMENT PRIMARY KEY,
  company_id       INT NOT NULL,
  job_role         VARCHAR(100) NOT NULL,
  package_lpa      DECIMAL(5,2) NOT NULL CHECK (package_lpa > 0),
  drive_date       DATE NOT NULL,
  eligibility_cgpa DECIMAL(4,2) NOT NULL CHECK (eligibility_cgpa BETWEEN 0 AND 10),
  FOREIGN KEY (company_id) REFERENCES company(company_id)
);

-- ---------- REGISTERS_FOR (ternary: Student M : Placement_Drive N via Coordinator) ----------
CREATE TABLE registers_for (
  student_id        INT NOT NULL,
  drive_id          INT NOT NULL,
  coordinator_id    INT NOT NULL,
  registration_date DATE NOT NULL,
  PRIMARY KEY (student_id, drive_id),
  FOREIGN KEY (student_id) REFERENCES student(student_id) ON DELETE CASCADE,
  FOREIGN KEY (drive_id) REFERENCES placement_drive(drive_id) ON DELETE CASCADE,
  FOREIGN KEY (coordinator_id) REFERENCES coordinator(coordinator_id)
);

-- ---------- PLACEMENT_OFFER (issues: Drive 1:N, receives: Student 1:N) ----------
CREATE TABLE placement_offer (
  offer_id        INT AUTO_INCREMENT PRIMARY KEY,
  drive_id        INT NOT NULL,
  student_id      INT NOT NULL,
  offered_package DECIMAL(5,2) NOT NULL CHECK (offered_package > 0),
  offer_date      DATE NOT NULL,
  offer_status    ENUM('Offered','Accepted','Declined') NOT NULL DEFAULT 'Offered',
  UNIQUE (drive_id, student_id),
  FOREIGN KEY (drive_id) REFERENCES placement_drive(drive_id),
  FOREIGN KEY (student_id) REFERENCES student(student_id)
);

-- ---------- VIEW: derived attribute Student_Age ----------
CREATE VIEW student_details AS
SELECT s.*, TIMESTAMPDIFF(YEAR, s.dob, CURDATE()) AS age,
       (SELECT GROUP_CONCAT(phone) FROM student_phone p WHERE p.student_id = s.student_id) AS phones
FROM student s;

-- =====================================================================
--  SAMPLE DATA
-- =====================================================================
INSERT INTO department (dept_name) VALUES
('Computer Applications'), ('Computer Science'), ('Information Science'), ('Electronics');

INSERT INTO coordinator (name, email, dept_id, head_id) VALUES
('Dr. Ramesh Kumar', 'ramesh@college.edu', 1, NULL),
('Prof. Anita Rao',  'anita@college.edu',  1, 1),
('Prof. Suresh Patil','suresh@college.edu', 2, 1);

INSERT INTO company (company_name, location, contact_email) VALUES
('Infosys', 'Bengaluru', 'hr@infosys.com'),
('TCS', 'Pune', 'campus@tcs.com'),
('MathCo', 'Bengaluru', 'careers@mathco.com');

INSERT INTO student (first_name, last_name, dob, email, cgpa, dept_id) VALUES
('Padmaja', 'Bill', '2004-05-15', 'padmaja@student.edu', 8.90, 1),
('Rahul', 'Sharma', '2003-08-20', 'rahul@student.edu', 7.50, 2),
('Sneha', 'Joshi', '2004-01-10', 'sneha@student.edu', 9.10, 1);

INSERT INTO student_phone VALUES (1,'9876543210'), (1,'8765432109'), (2,'9123456780'), (3,'9988776655');

INSERT INTO internship (role, duration_months, stipend, deadline, company_id, coordinator_id) VALUES
('Data Analyst Intern', 6, 25000, '2027-03-31', 3, 2),
('Software Developer Intern', 3, 15000, '2027-02-28', 1, 2),
('Cloud Intern', 4, 20000, '2027-04-15', 2, 3);

INSERT INTO internship_application (student_id, internship_id, application_date, status) VALUES
(1, 1, '2026-12-01', 'Shortlisted'), (2, 2, '2026-12-05', 'Pending'), (3, 1, '2026-12-03', 'Accepted');

INSERT INTO internship_record VALUES
(1, 1, 3, '2026-12-10', '2027-06-10', 'Excellent', 'Ongoing');

INSERT INTO placement_drive (company_id, job_role, package_lpa, drive_date, eligibility_cgpa) VALUES
(1, 'Systems Engineer', 4.50, '2027-01-20', 6.50),
(3, 'AI Analyst', 8.00, '2027-02-10', 8.00);

INSERT INTO registers_for VALUES (1, 2, 2, '2026-12-15'), (2, 1, 3, '2026-12-16'), (3, 2, 2, '2026-12-15');

INSERT INTO placement_offer (drive_id, student_id, offered_package, offer_date, offer_status) VALUES
(2, 3, 8.00, '2027-02-12', 'Offered'),
(1, 2, 4.50, '2027-01-22', 'Accepted'),
(2, 1, 8.00, '2027-02-12', 'Offered');

-- ---------- USEFUL QUERIES ----------
-- SELECT * FROM student_details;
-- SELECT c.company_name, COUNT(o.offer_id) offers FROM company c
--   JOIN placement_drive d ON d.company_id=c.company_id
--   LEFT JOIN placement_offer o ON o.drive_id=d.drive_id GROUP BY c.company_id;
