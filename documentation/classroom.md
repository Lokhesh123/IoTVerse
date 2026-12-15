# IoTVerse classroom

## Start here

Run the repository quick start, then open Learn. Guests can browse lessons, open component examples and use the simulator. Registration creates a student account. For the first administrator, expand Administrator setup in the registration form and use the generated ADMIN_CODE in the ignored .env file. Treat this as a reusable enrollment secret. Rotate it in .env and recreate the platform container if disclosed. There is no preset account. Administrators can assign instructor access from Admin. The database and API use the ADMIN role for the super administrator.

## Beginner course

Choose Learn → Start here for **Arduino & IoT for beginners**. The 12 labs cover the LED circuit, setup and loop, timing, D12 versus D13, buttons, analog input, PWM, servo control, temperature, I2C and MQTT. Each lesson includes English instructions and a quiz with optional Tamil or Tanglish hints. Save your draft before opening a starter. Guide shows the activity inside the simulator. Return to Learn to resume the selected step in this tab.

Guests can practice. Signed-in learners can retry quizzes and earn a certificate by passing the course. Flyway V5 creates a separate course and leaves existing completion records intact. Run `node tests/beginner.mjs` from frontend with LAB_URL set to a disposable classroom to test the full learner flow.

## Administration

The admin console includes five read-only reports. Search by name or email in Learner progress, Certificates and Device inventory. Quiz results accepts a course or lesson title and counts every attempt, including retries. Audit log searches administrator names, emails, actions and details across recorded events. Refresh reloads the current page. Export page CSV downloads up to 50 displayed records with original timestamps. Keep exports private because they can include personal details. Device access keys are excluded.

Administrators work in a separate console at **/admin** (for example http://127.0.0.1:5011/admin), with its own sign-in. Students and instructors are refused there. Administrators also see **Admin console ↗** in the classroom sidebar. Register the first administrator in the classroom under Account with ADMIN_CODE, then sign in at /admin. Only administrators can use the management endpoints. The dashboard refresh button reloads the classroom and admin data. Catalog changes appear on the next page load in other browsers.

- **Overview** shows account and project counts, seven-day registrations, open grading work, quiz results, lesson progress, certificates and the last 30 administrative changes. Learners are counted once per course when they complete a lesson.
- **Users** supports search, creation, display names, role changes and suspension. Administrators cannot change their own account here. Suspension revokes existing browser sessions and blocks the account's cloud telemetry keys while suspended. After restoration the user signs in again.
- **Courses** supports creation, renaming, instructor assignment and archiving. Select Lessons to create teaching material. Archiving hides the course, lessons and assignments while retaining historical progress, submissions and certificate titles.
- **Components** configures the existing simulator catalog. Set labels, teaching notes and visibility. Hidden parts remain available to existing projects. Clear overrides and uncheck Hide to restore defaults. New physical models still require simulator implementation.
- **Sketches** writes sketches in an editor with a board choice and Check build (Uno and Nano), or captures the simulator draft with its circuit. Publish shows a sketch to every user under Classroom templates; Unpublish withdraws it; Delete removes it. Sketches are classroom templates, so the notes below apply.
- **Templates** (the same records) saves the current draft as a classroom template. Draft templates are administrator-only. Published templates share the circuit and every code tab with guests. Remove private credentials first. Open a saved template, edit it in the simulator, then select Replace saved circuit when saving. Uncheck Publish to withdraw it.
- **Assignments** supports creation, editing and archiving. Review submissions opens the grading workspace. Restoring an assignment retains submissions.
- **Settings** changes the classroom name and announcement, public student registration and assignment submission availability. Closing registration preserves administrator enrollment by code.

- **Libraries** searches the Arduino Library Manager index and installs a library with its declared dependencies, or installs an uploaded .zip of at most 8 MiB. Libraries go into the Docker volume `iotverse-libraries`, which every Uno, Nano, ESP32 and R4 compile mounts read-only, so no image rebuild is needed. Remove uninstalls one. A library whose library.properties does not declare its dependencies (for example DS18B20 without OneWire) needs them installed separately. Installs and searches download the index and need internet access from Docker.
- **Boards & flashing** chooses which boards students may flash from the simulator's Upload dialog, the default Nano bootloader, the ESP32 upload speed and full erase, and who may burn bootloaders (administrators, everyone or nobody). These are interface policies: flashing happens in the student's browser, so they are not a security boundary.

The Flyway V4 migration adds these controls to existing installations; V6 adds the flashing policy. Run `node --env-file=../.env tests/admin-console.mjs` in frontend against a disposable classroom only. It creates accounts, installs and removes a library, publishes and deletes a sketch, and changes then restores the flashing policy.

The classroom service is in platform/. It uses Java 17, Spring Boot, Spring Security, BCrypt, JWT, Spring JDBC and Flyway with MySQL 8.4. The compiler service remains separate. Data lives on [your MySQL server](server.md). Back up the database and .env separately. Changing JWT_SECRET invalidates existing logins. Auth tokens live in browser session storage for at most eight hours. The local draft and named local projects persist across accounts in a browser profile. Use separate profiles on shared machines. This is a trusted local learning installation. The broker permits anonymous local access and the compiler launcher controls the Docker daemon. Do not expose the stack directly to the Internet.

## Learning and assessment

The catalog has six starter courses and eight lessons. English, Tamil and Tanglish notes cover the built-in lessons. The quiz text and user interface are English. Instructor-authored content uses the language of its author. All courses are visible across this installation. Instructors create courses and attach lessons to the seven original starter labs. A lesson has a three-choice quiz. The first correct response earns 100 XP. Progress shows results from up to 100 recent attempts, a daily streak, badges, class ranking and printable course certificates. Completing all quizzes in a course earns its certificate. Adding a lesson invalidates that course's old certificates. These are local records of quiz completion.

In Basic electronics, open the timed blink challenge. Select Guide in the simulator. Build a series LED circuit from D13 to GND. Compile and run. Guide measures successive GPIO edge intervals and checks the external LED changed. The running check is local and independent of course quiz grades. Assignments use the current draft. Resubmitting replaces the snapshot and clears prior feedback. Instructors review snapshots and assign scores out of 100 for their own courses. Administrators can grade across courses. Opening an example or submission replaces the draft. Save first.

## Hardware

Use Learn → Components to explore the pin map, sketch and example circuit for each part. Classic Nano and Uno R3 use the ATmega328P execution engine and different Arduino CLI targets. The compiler accepts uno, nano, behavior or a supported native board identifier. Only one board per circuit is supported. Headers are simplified. Nano A6 and A7 are intended for analog use. [ESP32 and Arduino R4](boards.md) use a behavioral C++ runtime on the canvas, with separate native firmware downloads. Pico and Mega remain unsupported. The ESP-01 is a virtual UART bridge.

### Sensor experiments

In **Dashboard → Starter experiments → Automation**, open a circuit and press Run. Watch Serial as you move the slider or toggle the sensor. The Uno reads analog OUT on A0 or digital OUT on D2 and drives the output module on D9. Each sensor also has a standalone example in the simulator.

| Experiment | Input to try | Expected result |
| --- | --- | --- |
| Pressure mat | Increase force from 50% to 70% | Bulb lights at ADC reading 600 or higher |
| Bend to run | Bend to 10%, 50%, then 90% | Motor runs only in the middle range |
| Magnetic field detector | Move from 50% toward either pole | Bulb lights more than 200 ADC counts from center |
| UV indicator | Increase relative UV from 70% to 80% | Relay activates above 750 counts |
| Cabinet light | Bring the magnet near the reed switch | Bulb turns off |
| Tilt cutoff | Tip the platform | Motor stops |
| Touch-controlled fan | Hold the touch pad active | Fan runs until released |
| Vibration beacon | Toggle vibration on | Bulb lights while vibration is present |

Behavioral modules include analog and digital inputs, DHT pulse responses, HC-SR04 echo timing, a 200-step STEP/DIR driver, a common-cathode seven-segment module, and a 16×2 ASCII LCD with a simulated 0x27 I²C backpack. Driver modules display an output percentage from pin duty. Mechanical loads, contact switching, detailed electrical networks and calibrated physical measurements are outside these models. Use the buzzer volume control to enable browser audio. Simulated pins and power labels are for this lab only.

## Projects and live pairing

My projects remains browser-local. Learn → Projects saves private server copies of the current draft. Owners may allow the whole classroom to view or edit the latest revision. Owners can browse up to 20 revisions. Contributors append revisions. An outdated revision is rejected with HTTP 409. Reopen the latest version and review differences before resubmitting. This is revision-based collaboration without automatic source merging.

For a live experiment, sign in from two browser profiles. The host starts PWM dimmer, opens Pair, presses Host live lab and gives the code to a trusted participant. The participant opens Simulator → Pair → Join live lab. The host shares recent serial output, controls, simulated time and output values. Participants can change sliders and digital sensors. State is exchanged approximately twice per second. Keep Pair selected. Leaving ends hosting. Sessions expire after 20 seconds of inactivity or a server restart. Each account may host one session at a time.

## Cloud console

Cloud works like a small device console. Each device has **datastreams**, a **dashboard**, **automations** and an **event log**, all stored with the device and editable without code.

1. **Register a device.** Select + beside Devices, enter a name (lowercase letters, digits, hyphens) and pick a template. *Climate monitor* matches the Cloud messaging lab (temp, lamp, fan); *Smart light* uses virtual pins V0 to V2; *Blank* starts empty. Copy the device key shown once; the database stores only its hash. Use the name bench to pair with the Cloud messaging lab.
2. **Datastreams** are virtual pins. Each pin is the MQTT leaf topic `iotverse/<device>/<pin>` and carries a name, a type (integer, decimal or text), a range, a unit and decimals. Renaming a pin updates every widget and rule that uses it. Topics the board publishes without a datastream appear under the table with an Add button.
3. **Dashboard.** Select Edit dashboard to open the widget box. Click or drag a widget onto the 12-column grid, drag a tile to move it and its corner to resize it. Selecting a tile opens its settings: title, datastream, color, size and type options (on and off values, step, segment labels, chart points). Done saves. Widgets: switch, push button, slider, step control, segmented switch, gauge, value display, LED, chart and terminal.
4. **Live data.** The page connects to the broker and subscribes to `iotverse/<device>/#`. Control widgets publish to the datastream topic, so a running sketch that subscribed receives the value. Board readings update widgets at once and are stored at most once per second per datastream. A device is online with a reading in the last 30 seconds.
5. **Automations** read as sentences: *When temp > 35, then set fan to 1 and notify "Too hot: {value} °C"*. The platform evaluates rules on every stored value, including HTTP writes with the page closed. A rule fires when its condition becomes true and again only after it has been false. Set actions are stored, may trigger further rules up to three levels deep, and are published to the board while a dashboard is open. Notifications appear as toasts and under Events.
6. **Device info** shows the topics, a sketch generated from the dashboard (pins with controls or rule targets are subscribed, the rest are published every second) with Open in simulator, and MQTT and HTTP examples. Delete device removes its history, rules and events.

Send a value with the device key:

```sh
curl -X POST http://127.0.0.1:5011/api/school/send -H "X-Device-Key: <key>" \
  -H "Content-Type: application/json" -d '{"pin":"temp","value":"36.5"}'
```

The response lists the `actions` the automations produced and any notification `events`. The original body `{"value": 36}` still records a reading against the device's fixed 35 °C fan rule for older sketches and lessons.

Limits: 32 datastreams, 48 widgets and 24 automations per device, 64 KiB per dashboard, values up to 64 characters, about 2000 stored values per datastream, and charts read the latest 300. MQTT access is separate from authenticated HTTP access, and all local broker clients can see the same topics.

## Tutor

IoT Guru offers offline hints and basic circuit diagnostics. The optional server integration uses TUTOR_PROVIDER, TUTOR_URL, TUTOR_MODEL and TUTOR_KEY in .env. Supply the full provider endpoint. Ollama uses /api/chat and can run on the Docker Desktop host at http://host.docker.internal:11434/api/chat. The openai adapter expects the Chat Completions format and claude expects the Messages format. Keep API keys server-side. Leave TUTOR_URL empty to disable AI. Apply changes with docker compose up -d --no-deps platform. The learner explicitly sends the current code, parts, wiring and most recent build diagnostics. The most recent build can be from another draft. Remove secrets first. Review AI suggestions against the simulator.

## API summary

All endpoints below are relative to /api/school. Use JSON and a Bearer JWT from login or register except where indicated. The reverse proxy limits each request to 256 KiB.

| Route | Method | Purpose |
| --- | --- | --- |
| register, login | POST | Public. Email and password, plus name and optional adminCode on registration |
| catalog | GET | Public lessons, courses and assignments |
| me | GET | Account, role-specific views, progress and project metadata |
| admin | GET | Administrator analytics, course and assignment status, template index and recent events |
| admin/user, admin/course, admin/assignment, admin/component, admin/template, admin/settings | POST | Administrator controls |
| templates/{id} | GET | Public if published, otherwise administrators only |
| role | POST | Administrator sets id and role |
| courses, lessons, assignments | POST | Staff creation |
| quiz | POST | Lesson id and zero-based choice |
| submit, grade | POST | Assignment id and circuit, or submission id, score and feedback |
| projects, share | POST | Create or append a circuit, set access mode 0–2 |
| projects/{id} | GET | Accessible project revisions |
| devices, settings | POST | Register title or save device automation and widget order |
| readings/{id} | GET, POST | Owner history or a numeric value |
| send | POST | X-Device-Key header instead of JWT and a JSON numeric value field |
| tutor | GET, POST | Provider availability or a tutoring request |
| pair, pair/{id}/sync, pair/{id}/input, pair/{id}/end | POST | Create, synchronize, adjust input or end a session |
| pair/{id} | GET | Latest shared state |

Run tests from frontend with LAB_URL set to http://127.0.0.1:5011. Use npm test for engine and compilation tests. Run node tests/pins.mjs, node tests/workbench.mjs, node tests/browser.mjs, node tests/parts.mjs, node tests/cloud.mjs and node tests/pin12.mjs sequentially. Classroom tests create persistent test data, so use a disposable Compose project and database for node tests/classroom.mjs, node tests/console.mjs, node tests/pair.mjs and node --env-file=../.env tests/school.mjs. The last command includes instructor and administrator checks.

## Sharing libraries

Any signed-in user can share an Arduino library from the sketch editor: open **Libraries → Share your own library (.zip)…**. The dialog states that the library becomes public: every user can see it, include it and read its code for study purposes, with the sharer's name shown. Upload stays disabled until the user ticks that they understand, and the server refuses uploads without that acknowledgement.

- Each user may share up to 5 libraries (administrators have no limit), each a .zip of at most 8 MiB.
- The zip must hold exactly one library. Its folder and `name=` must be new, so nobody can replace a library someone else shared, one an administrator installed, or one built into the image (such as Servo).
- Only the person who shared a library, or an administrator, can remove it. Shares and removals appear in the administrators' activity log, and administrators can remove any library under **Libraries** in the admin console.
- Shared libraries build for Uno and Nano in the simulator and for every board under Upload. The ESP32 and R4 simulator does not use them.

The Flyway V7 migration adds the `shared_libraries` table.

## Uploading to real boards

In the simulator select **Upload** in the toolbar. The dialog builds real firmware for the board on the canvas, then **Choose port and upload** writes it from the browser. Use Chrome or Edge on a desktop, from http://127.0.0.1 or an https address, because Web Serial and WebUSB need a secure context.

| Board | How it uploads |
| --- | --- |
| Uno R3, Nano | Web Serial. DTR resets the board into its bootloader, then STK500 writes and verifies each page. Nano tries the new 115200 baud bootloader first, then the old 57600 one, unless an administrator fixed one. |
| ESP32 family | Web Serial with Espressif's esptool-js. The merged image (bootloader, partitions, app) is written from 0x0. Most boards reset into the ROM loader; otherwise hold BOOT and tap RESET. The chip must match the board selected on the canvas. The native build takes minutes. |
| UNO R4 Minima, Nano R4 | WebUSB DFU. Double-tap RESET so the LED fades, then choose the DFU device. |
| UNO R4 WiFi | Download the .bin and run `bossac -d --port=<port> -U -e -w sketch.ino.bin -R`. Its ESP32-S3 bridge protocol is not available to browsers. |

**Burn bootloader** appears for Uno and Nano projects when the policy allows it. Upload File → Examples → ArduinoISP to a second Uno, wire D13→SCK, D12→MISO, D11→MOSI and D10→target RESET plus 5V and GND, and choose the programmer's port. The dialog erases the target, writes the lock and fuse values from arduino:avr 1.8.6 (Uno low FF, high DE, extended FD; Nano high DA), writes optiboot or the old ATmegaBOOT, and locks the boot section.

