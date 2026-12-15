ALTER TABLE lessons ADD beginner_step SMALLINT UNIQUE;
INSERT INTO courses(title) VALUES ('Arduino & IoT for beginners');
SET @beginner_course = LAST_INSERT_ID();
INSERT INTO lessons(course,beginner_step,title,body,lab,question,choices,answer) VALUES
(@beginner_course,1,'Run your first sketch','A sketch is a program for your board. This one makes an LED, a small light, switch on and off. The Uno is the blue board. The red light beside it is the external LED.

Open Blink an LED and select Run. Wait for the sketch to compile. Watch the red LED and the yellow light on the board for two complete flashes. Select Pause, then Resume.

Both lights blink together because they share digital pin 13, labeled D13. Pausing freezes the circuit and its clock.',0,'What runs on the Uno to control the lights?','["The resistor","The sketch","The ground wire"]',1),
(@beginner_course,2,'Trace a complete circuit','An LED has two different legs. Current can flow from a HIGH output through the resistor and the positive leg of the LED, then back through its negative leg to ground (GND). The resistor limits current.

Trace the wires from D13 to the resistor, then to + on the LED. Find the wire from − to GND. Run the sketch. Select the resistor and compare 220 Ω with 1000 Ω.

The larger resistance makes the external LED dimmer. The built-in light has a separate resistor, so its brightness stays the same.',0,'Which component limits current in the external LED path?','["Resistor","USB connector","Ground pin"]',0),
(@beginner_course,3,'Read setup and loop','The board runs setup() once when the sketch starts. It then repeats loop(). The line pinMode(13, OUTPUT) tells the Uno to drive a signal on pin 13.

Open the sketch. Add Serial.println("Ready"); on a new line immediately after Serial.begin(9600); inside setup(). Run and open Serial.

Ready appears once. ON and OFF repeat because those two print statements are inside loop(). Restarting runs setup() again.',0,'Where should a startup message go if it should appear once per restart?','["Inside loop()","After every delay","Inside setup()"]',2),
(@beginner_course,4,'Change the blink rhythm','digitalWrite sets a pin HIGH or LOW. delay pauses the sketch for a number of milliseconds. One second is 1000 milliseconds.

Change only the first delay(1000) to delay(250). Leave the second delay at 1000. Run and compare the time the LED spends on and off.

The LED lights for a quarter second and stays dark for one second. A full cycle lasts 250 + 1000 = 1250 milliseconds.',0,'How long is one complete cycle after the edit?','["250 ms","1250 ms","1000 ms"]',1),
(@beginner_course,5,'Move the LED from D13 to D12','The built-in LED on an Uno R3 follows D13. An external LED follows the pin its wire reaches. Changing code leaves the wire in place.

In Blink, change 13 to 12 in pinMode and both digitalWrite calls. Open Checks. Change the pin for the resistor from D13 to D12. Run the sketch and compare the two LEDs.

Only the external LED blinks. If both lights blink, check for a wire joining D12 and D13. If neither blinks, check all three pin numbers and the resistor wire.',0,'Which change makes the external LED blink on D12?','["Move the resistor wire and change all three pin numbers","Change only the first delay","Join D12 directly to D13"]',0),
(@beginner_course,6,'Read a push button','A digital input can read HIGH or LOW. INPUT_PULLUP keeps D2 HIGH when the switch is open. Pressing the button connects D2 to ground, making the reading LOW.

Run Button control. Hold the button, release it, then press it again. Watch the LED and the numbers in Serial. Read the line that starts with bool down.

The sketch asks whether D2 is LOW. While pressed, that comparison is true, so Serial prints 1 and the LED lights. On release it prints 0.',1,'Why does Serial print 1 when the pin reads LOW?','["The button supplies 5 V","The sketch prints the pin number","The comparison with LOW is true"]',2),
(@beginner_course,7,'Measure a changing input','A potentiometer is an adjustable knob. Its middle terminal sends a changing voltage to A0. analogRead converts that voltage to a number from 0 to 1023 on the Uno.

Run PWM dimmer. Move the knob to its minimum, halfway point and maximum. Write down the three Serial readings. Select Serial in Plot to see the change over time.

The reading rises from about 0 through 512 to 1023. The board can distinguish many positions between the two ends.',2,'Which pin measures the knob position in this sketch?','["D9","A0","GND"]',1),
(@beginner_course,8,'Dim a light with PWM','Pulse-width modulation (PWM) switches a pin on and off quickly. Spending more time on makes the LED look brighter. On the Uno, analogWrite accepts a value from 0 to 255.

Find analogWrite(9, value / 4). The division fits the knob reading into the output range. Replace value / 4 with 64, run, and turn the knob. Repeat with 192.

Serial still reports knob movement. Brightness stays fixed until you change the number in the code. The LED is brighter at 192 than at 64.',2,'Which setting keeps the LED on for the largest fraction of time?','["192","64","0"]',0),
(@beginner_course,9,'Turn a servo motor','A servo moves its arm to a requested angle. The sketch converts the knob reading into an angle from 0 to 180 degrees. The control wire goes to D9.

Run Servo and buzzer. Turn the knob slowly. Stop near 45 degrees, then near 135 degrees. Watch the arm and the angle printed in Serial.

The servo follows the knob. The sketch starts the buzzer only above 90 degrees. Audio is optional, so you can use the displayed angle to predict when it turns on.',5,'At which angle does the sketch start sending a tone?','["Exactly 90 degrees","45 degrees","Any angle above 90 degrees"]',2),
(@beginner_course,10,'Read a temperature sensor','A sensor measures something in its surroundings. The LM75 measures temperature. The OLED is the display. The Uno reads the sensor and sends the result to the display.

Run Temperature screen. Select the LM75 and move its temperature slider. Try a lower value and a higher value. Watch the number on the OLED.

The number follows the sensor. The sketch reads and redraws repeatedly, so the display updates without restarting.',4,'Which part measures temperature?','["OLED display","LM75 sensor","Uno USB connector"]',1),
(@beginner_course,11,'Share two wires with I2C','I2C lets several devices share a pair of signal wires. SDA carries data and SCL carries the clock. An address tells the board which device should respond.

Trace SDA from the sensor and the display to A4, then trace SCL to A5. In the sketch, compare the address in Wire.beginTransmission with the address in screen.begin.

The sensor uses 0x48 and the display uses 0x3C. Their different addresses let the Uno read one and write to the other on the same wires.',4,'What tells the Uno which I2C device to contact?','["The device address","The wire color","The display brightness"]',0),
(@beginner_course,12,'Send a reading and control a lamp','An IoT device can send readings and receive commands. MQTT uses named channels called topics. A broker passes messages between devices that publish and subscribe.

Run Cloud messaging. Open Network and wait for the bench device to connect. Move the LM75 slider and look for temp messages. Enter lamp in Topic and 1 in Payload, then select Send. Send 0 next.

The board publishes temperature on temp and listens for commands on lamp. Sending 1 lights the LED and 0 turns it off. You have tested both directions of communication.',3,'Which message turns on the lamp?','["Topic temp with payload 1","Topic lamp with payload 0","Topic lamp with payload 1"]',2);
