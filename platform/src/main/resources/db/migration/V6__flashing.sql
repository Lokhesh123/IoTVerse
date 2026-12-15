-- Board flashing policy set by administrators, exposed in the public catalog.
ALTER TABLE school_settings ADD COLUMN flash JSON NULL;
UPDATE school_settings SET flash=JSON_OBJECT('uno',TRUE,'nano',TRUE,'esp32',TRUE,'r4',TRUE,'nanoBootloader','auto','burn','admins','espBaud',460800,'espErase',FALSE) WHERE id=1;
