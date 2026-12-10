CREATE DATABASE IF NOT EXISTS cs10 CHARACTER SET utf8mb4;
USE cs10;
CREATE TABLE IF NOT EXISTS users (
 id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL,
 email VARCHAR(190) UNIQUE NOT NULL, password VARCHAR(255) NOT NULL,
 role ENUM('student','landlord') NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token CHAR(64) PRIMARY KEY, user_id INT NOT NULL,
 expires DATETIME NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS listings (
 id INT AUTO_INCREMENT PRIMARY KEY, landlord_id INT NOT NULL,
 name VARCHAR(120) NOT NULL, address VARCHAR(255) NOT NULL,
 price DECIMAL(10,2) NOT NULL, amenities VARCHAR(500) NOT NULL,
 description TEXT NOT NULL, available INT NOT NULL,
 lat DECIMAL(9,6), lon DECIMAL(9,6), google_maps_url TEXT, google_maps_embed TEXT, archived BOOLEAN DEFAULT FALSE,
 FOREIGN KEY(landlord_id) REFERENCES users(id),
 CHECK(price>0), CHECK(available>=0)
);
CREATE TABLE IF NOT EXISTS inquiries (
 id INT AUTO_INCREMENT PRIMARY KEY, listing_id INT NOT NULL,
 student_id INT NOT NULL, message VARCHAR(2000) NOT NULL,
 reply VARCHAR(2000), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(listing_id) REFERENCES listings(id),
 FOREIGN KEY(student_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS rents (
 id INT AUTO_INCREMENT PRIMARY KEY, listing_id INT NOT NULL,
 student_id INT NOT NULL, due DATE NOT NULL, amount DECIMAL(10,2) NOT NULL,
 paid_at DATETIME, UNIQUE(listing_id,student_id,due),
 FOREIGN KEY(listing_id) REFERENCES listings(id),
 FOREIGN KEY(student_id) REFERENCES users(id), CHECK(amount>0)
);
CREATE TABLE IF NOT EXISTS payments (
 id INT AUTO_INCREMENT PRIMARY KEY, rent_id INT NOT NULL UNIQUE,
 external_id VARCHAR(100) NOT NULL UNIQUE, invoice_id VARCHAR(100) UNIQUE,
 checkout_url VARCHAR(1000), status VARCHAR(20) DEFAULT 'PENDING',
 FOREIGN KEY(rent_id) REFERENCES rents(id)
);

CREATE TABLE IF NOT EXISTS rent_plans (
 id INT AUTO_INCREMENT PRIMARY KEY, listing_id INT NOT NULL, student_id INT NOT NULL,
 start_due DATE NOT NULL, end_due DATE NOT NULL, amount DECIMAL(10,2) NOT NULL, active BOOLEAN DEFAULT TRUE,
 UNIQUE(listing_id,student_id,start_due), FOREIGN KEY(listing_id) REFERENCES listings(id), FOREIGN KEY(student_id) REFERENCES users(id), CHECK(end_due>=start_due), CHECK(amount>0)
);

CREATE TABLE IF NOT EXISTS listing_photos (
 id INT AUTO_INCREMENT PRIMARY KEY, listing_id INT NOT NULL,
 label VARCHAR(80) NOT NULL DEFAULT 'Property photo', mime VARCHAR(32) NOT NULL, data MEDIUMBLOB NOT NULL, cover BOOLEAN NOT NULL DEFAULT FALSE,
 FOREIGN KEY(listing_id) REFERENCES listings(id) ON DELETE CASCADE
);
