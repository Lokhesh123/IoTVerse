-- Libraries users share with the whole classroom. The files live in the
-- compiler's iotverse-libraries volume; this records who shared each one.
CREATE TABLE shared_libraries (
 name VARCHAR(80) PRIMARY KEY,
 folder VARCHAR(120) NOT NULL,
 owner BIGINT NOT NULL,
 size_kb INT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(owner) REFERENCES users(id)
);
