export const beginnerNotes = [
  [
    "Run கொடுத்தால் நிரல் இயங்கி இரண்டு LED விளக்குகளும் ஒன்றாக மின்னும். Pause கொடுத்தால் இயக்கம் நிற்கும்.",
    "Run kudutha rendu LED-um serndhu blink aagum. Pause kudutha simulation nirkum.",
  ],
  [
    "D13 முதல் மின்தடை, LED, GND வரை கம்பிகளைப் பின்தொடருங்கள். மின்தடை அதிகரித்தால் வெளிப்புற LED மங்கும்.",
    "D13-la irundhu resistor, LED, GND varaikkum wire-a paarunga. Resistance adhigamaana LED mangum.",
  ],
  [
    "setup() தொடக்கத்தில் ஒருமுறை இயங்கும். loop() மீண்டும் மீண்டும் இயங்கும். Serial பகுதியில் செய்திகளைப் பாருங்கள்.",
    "setup() start-la oru murai odum. loop() thirumba thirumba odum. Serial-la messages paarunga.",
  ],
  [
    "முதல் தாமதத்தை 250 ms ஆக மாற்றுங்கள். விளக்கு 250 ms எரிந்து 1000 ms அணைந்திருக்கும்.",
    "Mudhal delay-a 250 ms aakkunga. LED 250 ms eriyum, 1000 ms off-a irukkum.",
  ],
  [
    "pinMode மற்றும் இரண்டு digitalWrite வரிகளிலும் 12 என மாற்றுங்கள். Checks பகுதியில் மின்தடைக் கம்பியை D12-க்கு மாற்றுங்கள்.",
    "Moonu idathilum 13-ai 12-a maathunga. Checks-la resistor wire-ai D12-kku maathunga.",
  ],
  [
    "பொத்தானை அழுத்தும்போது D2 மதிப்பு LOW. LOW உடன் ஒப்பிடுவது உண்மை என்பதால் Serial பகுதியில் 1 வரும்.",
    "Button press pannina D2 LOW. LOW-nu compare pannuradhu true, adhanaala Serial-la 1 varum.",
  ],
  [
    "சுழல் மின்தடையைத் திருப்பி A0 அளவைப் பாருங்கள். நடுவில் சுமார் 512 வரும்.",
    "Knob-a thiruppi A0 reading paarunga. Naduvula sumaar 512 varum.",
  ],
  [
    "PWM மதிப்பு அதிகரித்தால் விளக்கு அதிக நேரம் எரியும். 64 மற்றும் 192 மதிப்புகளை ஒப்பிடுங்கள்.",
    "PWM value adhigamaana LED adhiga neram on-a irukkum. 64-um 192-um compare pannunga.",
  ],
  [
    "சுழல் மின்தடையைத் திருப்பினால் சர்வோ கோணம் மாறும். 90 பாகைக்கு மேல் ஒலி தொடங்கும்.",
    "Knob-a thiruppina servo angle maarum. 90 degree-ku mela buzzer on aagum.",
  ],
  [
    "LM75 வெப்பநிலையை அளக்கிறது. அதன் மதிப்பை மாற்றி OLED திரையில் புதிய அளவைப் பாருங்கள்.",
    "LM75 temperature-a measure pannum. Slider-a maathi OLED-la pudhu value paarunga.",
  ],
  [
    "SDA தரவையும் SCL கடிகாரத் துடிப்பையும் கொண்டு செல்கின்றன. ஒவ்வொரு சாதனத்திற்கும் தனி முகவரி உண்டு.",
    "SDA-la data, SCL-la clock signal pogum. Ovvoru device-kum thani address irukku.",
  ],
  [
    "Network பகுதியில் temp செய்திகளைப் பாருங்கள். lamp தலைப்புக்கு 1 அனுப்பினால் விளக்கு எரியும். 0 அனுப்பினால் அணையும்.",
    "Network-la temp messages paarunga. lamp topic-ku 1 anuppina LED on, 0 anuppina off.",
  ],
];
