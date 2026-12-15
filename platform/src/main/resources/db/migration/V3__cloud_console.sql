-- Blynk-style cloud console: each device carries its own datastreams, widget
-- layout and automations as one JSON document, and every datastream write is
-- kept so charts, last-seen and edge-triggered rules work with the page closed.
ALTER TABLE virtual_devices ADD COLUMN dashboard JSON NULL;
CREATE TABLE datastream_values (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, device BIGINT NOT NULL, pin VARCHAR(16) NOT NULL, value VARCHAR(64) NOT NULL,
 source CHAR(1) NOT NULL DEFAULT 'd', created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
 INDEX(device,pin,id), INDEX(device,source,id), FOREIGN KEY(device) REFERENCES virtual_devices(id) ON DELETE CASCADE
);
CREATE TABLE device_events (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, device BIGINT NOT NULL, title VARCHAR(160) NOT NULL, level VARCHAR(8) NOT NULL DEFAULT 'info',
 created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3), INDEX(device,id), FOREIGN KEY(device) REFERENCES virtual_devices(id) ON DELETE CASCADE
);
