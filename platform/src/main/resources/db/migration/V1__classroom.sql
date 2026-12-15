CREATE TABLE users (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, email VARCHAR(160) UNIQUE NOT NULL,
 display_name VARCHAR(60) NOT NULL, password_hash CHAR(60) NOT NULL,
 authority ENUM('STUDENT','INSTRUCTOR','ADMIN') NOT NULL DEFAULT 'STUDENT',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE courses (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, teacher BIGINT, title VARCHAR(120) NOT NULL,
 FOREIGN KEY(teacher) REFERENCES users(id)
);
CREATE TABLE lessons (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, course BIGINT NOT NULL, title VARCHAR(120) NOT NULL,
 body TEXT NOT NULL, lab INT NOT NULL, question TEXT NOT NULL, choices JSON NOT NULL, answer INT NOT NULL,
 FOREIGN KEY(course) REFERENCES courses(id) ON DELETE CASCADE
);
CREATE TABLE quiz_attempts (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, student BIGINT NOT NULL, lesson BIGINT NOT NULL,
 choice INT NOT NULL, passed BOOLEAN NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(student) REFERENCES users(id), FOREIGN KEY(lesson) REFERENCES lessons(id) ON DELETE CASCADE
);
CREATE TABLE student_progress (
 student BIGINT NOT NULL, lesson BIGINT NOT NULL, completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(student,lesson), FOREIGN KEY(student) REFERENCES users(id), FOREIGN KEY(lesson) REFERENCES lessons(id) ON DELETE CASCADE
);
CREATE TABLE projects (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, owner BIGINT NOT NULL, title VARCHAR(120) NOT NULL,
 shared BOOLEAN DEFAULT FALSE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(owner) REFERENCES users(id)
);
CREATE TABLE project_versions (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, project BIGINT NOT NULL, circuit JSON NOT NULL, author BIGINT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(author) REFERENCES users(id), FOREIGN KEY(project) REFERENCES projects(id)
);
CREATE TABLE assignments (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, course BIGINT NOT NULL, instructions TEXT NOT NULL, FOREIGN KEY(course) REFERENCES courses(id) ON DELETE CASCADE
);
CREATE TABLE assignment_submissions (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, assignment BIGINT NOT NULL, student BIGINT NOT NULL, circuit JSON NOT NULL,
 score INT, feedback TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE(assignment,student),
 FOREIGN KEY(student) REFERENCES users(id), FOREIGN KEY(assignment) REFERENCES assignments(id) ON DELETE CASCADE
);
CREATE TABLE virtual_devices (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, owner BIGINT NOT NULL, title VARCHAR(60) NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE,
 threshold DOUBLE NOT NULL DEFAULT 35, automation BOOLEAN DEFAULT TRUE, widgets JSON NOT NULL, UNIQUE(owner,title),
 FOREIGN KEY(owner) REFERENCES users(id)
);
CREATE TABLE sensor_data (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, device BIGINT NOT NULL, reading DOUBLE NOT NULL, fan BOOLEAN NOT NULL, alarm BOOLEAN NOT NULL,
 created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3), INDEX(device,id), FOREIGN KEY(device) REFERENCES virtual_devices(id) ON DELETE CASCADE
);
CREATE TABLE certificates (
 student BIGINT NOT NULL, course BIGINT NOT NULL, issued TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(student,course), FOREIGN KEY(student) REFERENCES users(id), FOREIGN KEY(course) REFERENCES courses(id) ON DELETE CASCADE
);
INSERT INTO courses(title) VALUES ('Introduction to IoT'),('Basic electronics'),('Arduino fundamentals'),('Sensors and actuators'),('IoT communication'),('Advanced IoT');
INSERT INTO lessons(course,title,body,lab,question,choices,answer) VALUES
(1,'From measurement to action','A connected device measures a condition, sends a message and responds to commands. In Cloud messaging, move the LM75 slider. Follow temp on Network and publish 1 to lamp.',3,'Which part measures temperature?','["ESP-01","LM75","LED"]',1),
(2,'Limit LED current','Current flows through a forward-biased LED. The series resistance limits that current. In Blink, change 220 Ω to 1 kΩ and compare brightness.',0,'Which resistance gives less current at the same voltage?','["220 Ω","100 Ω","1 kΩ"]',2),
(3,'Read a digital input','INPUT_PULLUP holds an open switch HIGH. Pressing the button connects D2 to ground. Check D2 in Plot before and during the press.',1,'What does digitalRead(2) return while pressed?','["LOW","HIGH","1023"]',0),
(3,'Scale analog input','The Uno ADC has 1024 possible readings. Divide the reading by four before sending it to an 8-bit PWM output. Turn the potentiometer halfway and inspect D9.',2,'What PWM command corresponds to an ADC reading of 512?','["512","128","255"]',1),
(4,'Drive a servo','The servo interprets pulse width as position. Adjust the knob and pause. Compare rising and falling edges on D9 using the logic analyzer.',5,'What changes the servo position?','["Pulse width","Serial baud rate","LED color"]',0),
(5,'Share an I²C bus','A4 carries data and A5 carries clock. The LM75 and OLED use different addresses. Disconnect SDA to see what happens when data cannot travel.',4,'Which line carries data?','["SCL","CS","SDA"]',2),
(5,'Shift data over SPI','The matrix receives a register and a byte on DIN. CLK times the bits. CS tells the chip when a transaction ends. Inspect D13 while the pattern moves.',6,'Which pin carries SPI clock on the Uno?','["D13","A4","D2"]',0),
(6,'Edge automation','A local rule can keep working when a dashboard disconnects. Open Cloud, register a virtual device, then compare samples at 34 and 36 °C with the threshold at 35.',3,'When should a greater-than 35 °C rule trigger?','["At 34","At 35","At 36"]',2);
INSERT INTO assignments(course,instructions) VALUES (2,'Connect a red LED through a resistor. Set both delays to 200 ms and submit the working circuit.'),(3,'Modify Button control to turn the LED on when the button is released. Submit the sketch with its circuit.');
