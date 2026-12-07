-- Rekordo Detail — demo data for the first organization (premium detailing studio in Vienna).
-- Run in SQL Editor as postgres. Re-running wipes and recreates the demo data of that organization.
DO $$
DECLARE
  org uuid := (SELECT id FROM organizations ORDER BY created_at LIMIT 1);
  i int; j int; k int; n int;
  cid bigint; vid bigint; sid bigint; stid bigint; aid bigint;
  d timestamptz; amt numeric; disc int; st text; rd text;
  svc record;
  staff_ids bigint[]; client_ids bigint[]; detailer_ids bigint[];

  -- clients: name | phone | nationality | city | language | occupation | hobbies | interests | coffee | tea | water | music | temp | time | messenger | tags | notes
  c text[][] := ARRAY[
    ['Alexander Hoffmann','+43 664 2183 551','Austrian','Wien 1010','German','Investment banker','golf;sailing','watches;classic cars','Double espresso','—','Vöslauer still','Jazz','20','Morning','WhatsApp','VIP;Regular','Prefers pickup by 17:00. Never park in the sun.'],
    ['Dmitri Volkov','+43 676 9012 774','Russian','Wien 1190','Russian','Real estate developer','hunting;tennis','supercars;art','Americano, no sugar','Black tea with lemon','Evian','Russian rock','19','Evening','Telegram','VIP;Collector','Owns 4 cars with us. Always ceramic top-up.'],
    ['Sophie Wagner','+43 699 1834 220','Austrian','Wien 1130','German','Architect','yoga;skiing','design;interiors','Oat flat white','Green sencha','Römerquelle sparkling','Indie pop','21','Weekend','Email','Regular','Very detail-oriented about interior.'],
    ['Khalid Al-Mansouri','+43 660 5521 908','Emirati','Wien 1010 (Park Hyatt)','English','Family office','falconry;horse riding','hypercars;fragrances','Arabic coffee','Karak chai','Fiji','Arabic lounge','18','Afternoon','WhatsApp','VIP;Seasonal','In Vienna Jun–Sep. Valet pickup from hotel.'],
    ['Lukas Steiner','+43 650 7712 341','Austrian','Klosterneuburg','German','Surgeon','cycling;wine','track days','Espresso macchiato','—','Gasteiner still','Classical','20','Early morning','Phone','Regular','Brings the GT3 RS before every track day.'],
    ['Elena Petrova','+43 664 4410 087','Ukrainian','Wien 1040','Ukrainian','Fashion boutique owner','pilates;travel','fashion;photography','Cappuccino','Herbal rooibos','Vöslauer sparkling','Deep house','22','Midday','Instagram','VIP','Likes before/after photos for her stories.'],
    ['Markus Gruber','+43 676 3350 129','Austrian','Baden','German','Construction company CEO','hunting;fishing','offroad','Filter coffee, milk','—','Tap water','Austropop','19','Morning','Phone','Regular;Fleet','Company fleet of 6 vans + private G63.'],
    ['Isabella Rossi','+43 699 8821 456','Italian','Wien 1080','Italian','Opera singer','theatre;cooking','vintage Ferrari','Ristretto','Chamomile','San Pellegrino','Opera','21','Afternoon','WhatsApp','VIP','No strong fragrances in the cabin (voice).'],
    ['Thomas Berger','+43 650 2290 813','German','Wien 1180','German','IT entrepreneur','running;gaming','EVs;tech','Cold brew','—','Vöslauer still','Electronic','20','Evening','Slack/Email','Regular','Tesla + Taycan. Asks about PPF on EVs.'],
    ['Natalia Kowalska','+43 664 7781 902','Polish','Wien 1030','Polish','Dentist','dancing;horse riding','equestrian','Latte','Earl Grey','Römerquelle still','Pop','22','Saturday','WhatsApp','Regular',''],
    ['Omar Haddad','+43 660 1209 334','Lebanese','Wien 1020','Arabic','Restaurant group owner','football;padel','cars;food','Turkish coffee','Mint tea','Evian','Arabic pop','19','Late evening','WhatsApp','VIP;Referral','Referred 3 new clients.'],
    ['Florian Mayer','+43 676 6623 017','Austrian','Mödling','German','Lawyer','golf','classic Porsche','Espresso','—','Vöslauer sparkling','Jazz','20','Morning','Email','Regular','911 (964) — handle with care, original paint.'],
    ['Anna Schmid','+43 699 3398 640','Swiss','Wien 1090','German','Pharma executive','skiing;reading','sustainability','Oat cappuccino','Matcha','Still water','Classical','21','Morning','Email','Regular',''],
    ['Viktor Novak','+43 664 5502 771','Croatian','Wien 1100','Croatian','Logistics company owner','boats;fishing','yachts','Espresso, sugar','—','Jamnica','Balkan','19','Afternoon','Viber','Fleet','Company trucks interior cleaning monthly.'],
    ['Charlotte Weber','+43 650 4417 255','Austrian','Wien 1190','German','Art gallery owner','painting;opera','contemporary art','Flat white','Jasmine tea','Römerquelle sparkling','Classical','21','Afternoon','Phone','VIP',''],
    ['Maximilian Huber','+43 676 8890 432','Austrian','Wien 1010','German','Hotel owner','skiing;wine','hospitality','Melange','—','Vöslauer still','Austropop','20','Morning','Phone','VIP;Fleet','Hotel shuttle fleet + private Bentley.'],
    ['Yuki Tanaka','+43 660 3381 199','Japanese','Wien 1070','English','Diplomat','calligraphy;golf','JDM classics','Drip coffee','Gyokuro','Still water','Ambient','20','Weekday','Email','Regular','Diplomatic plates — invoices to embassy.'],
    ['Andrei Ionescu','+43 664 9920 518','Romanian','Wien 1150','Romanian','Crypto investor','boxing;poker','hypercars','Double espresso','—','Red Bull','Hip-hop','18','Late evening','Telegram','VIP','Pays in full upfront.'],
    ['Julia Fischer','+43 699 6610 287','Austrian','Perchtoldsdorf','German','Interior designer','tennis;dogs','design','Cappuccino','Fruit tea','Römerquelle still','Pop','22','Midday','Instagram','Regular','Golden retriever — lots of dog hair.'],
    ['Sebastian Klein','+43 650 1147 663','German','Wien 1060','German','Film producer','surfing;photography','cinema','Americano','—','Vöslauer sparkling','Soundtracks','20','Flexible','WhatsApp','Regular','Range Rover used on set — mud.'],
    ['Leila Karimi','+43 676 2236 904','Iranian','Wien 1190','English','Plastic surgeon','yoga;travel','wellness','Oat latte','Persian black tea','Fiji','Lounge','21','Morning','WhatsApp','VIP',''],
    ['Paul Lechner','+43 664 7709 342','Austrian','Wien 1220','German','Car dealer','motorsport','racing','Espresso','—','Tap water','Rock','19','Morning','Phone','Partner','Sends cars before handover to his buyers.'],
    ['Marie Dubois','+43 699 5523 870','French','Wien 1040','French','Diplomat','ballet;wine','French classics','Café crème','Darjeeling','Evian','Chanson','21','Weekday','Email','Regular',''],
    ['Georg Pichler','+43 676 4489 125','Austrian','Gmunden','German','Industrialist','hunting;sailing','classic cars','Melange','—','Gasteiner','Classical','20','Weekend','Phone','VIP;Collector','Collection of 9 classics in Gmunden — pickup by truck.'],
    ['Daria Sokolova','+43 660 8834 516','Russian','Wien 1030','Russian','Ballet dancer','ballet;reading','fashion','Raf coffee','Green tea','Borjomi','Classical','22','Afternoon','Telegram','Regular',''],
    ['Fabian Koller','+43 664 3307 461','Austrian','Wien 1130','German','Startup founder','padel;running','EVs','Oat flat white','—','Still water','Electronic','20','Evening','Slack/Email','Regular',''],
    ['Amira Benali','+43 699 2246 739','Moroccan','Wien 1050','French','Event agency owner','dance;travel','luxury events','Café au lait','Mint tea','San Pellegrino','Afro house','21','Midday','WhatsApp','Partner','Wedding cars — books Rolls for events.'],
    ['Stefan Wimmer','+43 650 9914 208','Austrian','St. Pölten','German','Farmer & landowner','hunting','tractors;offroad','Filter coffee','—','Tap water','Volksmusik','19','Morning','Phone','Regular','G-Class after hunting season — heavy interior.'],
    ['Victoria Lang','+43 676 7718 650','British','Wien 1010','English','Hedge fund partner','polo;golf','horses;art','Flat white','English breakfast','Evian','Jazz','20','Weekend','Email','VIP',''],
    ['Nikola Jovanović','+43 664 1150 897','Serbian','Wien 1160','Serbian','Construction','football','BMW M','Espresso','—','Knjaz Miloš','Balkan','19','Evening','Viber','Regular','']
  ];

  -- vehicles: owner index (1-based) | brand | model | year | color | protection
  v text[][] := ARRAY[
    ['1','Bentley','Continental GT Speed','2024','Verdant green','ppf_film'],
    ['1','Porsche','911 Turbo S','2023','GT Silver','both'],
    ['2','Rolls-Royce','Cullinan Black Badge','2024','Black','both'],
    ['2','Lamborghini','Urus Performante','2023','Arancio','ppf_film'],
    ['2','Mercedes-AMG','G 63','2024','Matte black','ceramic_coating'],
    ['2','Ferrari','SF90 Stradale','2023','Rosso Corsa','both'],
    ['3','Porsche','Taycan 4S','2023','Frozen blue','ceramic_coating'],
    ['4','Bugatti','Chiron Sport','2022','Blue carbon','both'],
    ['4','Rolls-Royce','Ghost','2024','Arctic white','ppf_film'],
    ['5','Porsche','911 GT3 RS','2024','Python green','ppf_film'],
    ['6','Mercedes-Benz','G 500','2023','Pink pearl','ceramic_coating'],
    ['7','Mercedes-AMG','G 63','2022','Obsidian black','none'],
    ['7','Mercedes-Benz','Sprinter','2021','White','none'],
    ['8','Ferrari','Roma','2023','Bianco Cervino','ceramic_coating'],
    ['9','Tesla','Model S Plaid','2023','Ultra red','none'],
    ['9','Porsche','Taycan Turbo S','2024','Volcano grey','ppf_film'],
    ['10','Audi','Q8 e-tron','2023','Glacier white','ceramic_coating'],
    ['11','Lamborghini','Revuelto','2024','Verde Mantis','both'],
    ['11','Range Rover','SV LWB','2024','Carpathian grey','ceramic_coating'],
    ['12','Porsche','911 Carrera (964)','1991','Guards red','none'],
    ['13','Volvo','XC90 Recharge','2023','Crystal white','none'],
    ['14','BMW','X7 M60i','2023','Black sapphire','ceramic_coating'],
    ['15','Bentley','Bentayga EWB','2024','Beluga black','ppf_film'],
    ['16','Bentley','Flying Spur','2023','Royal blue','ceramic_coating'],
    ['16','Mercedes-Benz','V-Class','2023','Obsidian black','none'],
    ['17','Nissan','GT-R Nismo','2022','Pearl white','ppf_film'],
    ['18','McLaren','750S','2024','Papaya spark','both'],
    ['18','Rolls-Royce','Spectre','2024','Dark emerald','both'],
    ['19','Audi','RS Q8','2023','Nardo grey','ceramic_coating'],
    ['20','Range Rover','Sport SVR','2022','Santorini black','none'],
    ['21','Porsche','Cayenne Turbo GT','2024','Chalk','ppf_film'],
    ['22','BMW','M5 CS','2022','Frozen green','ceramic_coating'],
    ['22','Mercedes-AMG','GT 63 S','2023','Designo grey','ppf_film'],
    ['23','Aston Martin','DBX 707','2024','Satin black','ceramic_coating'],
    ['24','Mercedes-Benz','300 SL Gullwing','1955','Silver','none'],
    ['24','Jaguar','E-Type Series 1','1963','British racing green','none'],
    ['25','Mini','Cooper S','2023','Chili red','none'],
    ['26','Polestar','2','2023','Snow','none'],
    ['27','Rolls-Royce','Phantom VIII','2022','Arctic white','both'],
    ['28','Mercedes-Benz','G 400d','2021','Olive green','none'],
    ['29','Bentley','Bentayga S','2023','Onyx','ceramic_coating'],
    ['29','Ferrari','Purosangue','2024','Blu Pozzi','both'],
    ['30','BMW','M4 Competition','2023','Isle of Man green','ceramic_coating']
  ];
  plates text[] := ARRAY['W 1A','W 7BX','W 777RR','W 4LU','W 63G','W 90SF','W 54TY','W 1BUG','W 2GH','W 3RS','W 500PK','BN 63MG','BN 21SV','W 1ROMA','W 3PLD','W 4TAY','W 8ETR','W 1REV','W 9SV','MD 964F','W 13XC','W 7XM','W 15BB','W 16FS','W 16VK','W 35GTR','W 750S','W 1SPC','MD 8RSQ','W 20SVR','W 21GTT','W 22M5','W 63GT','W 707D','GM 300SL','GM 1E','W 25MC','W 26PS','W 1PHA','P 400D','W 29BB','W 2PURO','W 4MC'];

  -- services: name | category | price | minutes | description
  s text[][] := ARRAY[
    ['Signature Hand Wash','Exterior','89','90','Two-bucket hand wash, wheels & arches, snow foam, hand dry, tyre dressing'],
    ['Premium Wash & Interior','Interior','189','180','Hand wash plus full interior vacuum, leather wipe-down, glass, trims'],
    ['Interior Deep Clean','Interior','349','300','Steam cleaning, shampoo carpets, leather cleaning & conditioning, odour treatment'],
    ['Leather Restoration','Interior','490','360','Leather deep clean, repair of wear, recolour and protective sealant'],
    ['One-Step Polish','Exterior','390','360','Decontamination and single-stage machine polish for gloss'],
    ['Paint Correction (2-step)','Exterior','890','720','Two-stage correction removing swirls and holograms, panel wipe'],
    ['Ceramic Coating 3 years','Protection','1290','900','Correction + 9H ceramic coating, 3-year warranty, wheels & glass'],
    ['Ceramic Coating 5 years','Protection','1890','1200','Full correction + multi-layer ceramic, 5-year warranty'],
    ['PPF Front (bonnet, bumper, mirrors)','Protection','1690','1080','Self-healing PPF on high-impact zones'],
    ['PPF Full Body','Protection','6490','2880','Full body self-healing paint protection film, invisible edges'],
    ['Ceramic Maintenance','Maintenance','149','120','Safe wash + coating top-up for coated vehicles'],
    ['Wheel Ceramic & Calipers','Upgrade','390','240','Wheels off, deep clean, ceramic on faces & barrels, calipers'],
    ['Window Tint (rear)','Upgrade','450','240','Premium nano-ceramic tint for rear windows'],
    ['Engine Bay Detail','Engine','129','90','Safe degrease, steam, dressing of plastics'],
    ['Pre-Sale / Handover Prep','Exterior','590','480','Full refresh before sale or delivery, photos included'],
    ['Headlight Restoration','Upgrade','160','90','Sanding, polishing and UV sealing of headlights']
  ];

  -- staff: name | position | role | pay type | hourly | daily | monthly | skills | employed since | positive | negative | ambition
  e text[][] := ARRAY[
    ['Kirill Avdeev','Owner','Owner','monthly','','','6500','Paint Correction;Ceramic Coating;Polishing','2022-03-01','Perfectionist;Leader','Takes too much on himself','Open a second studio in Salzburg'],
    ['Lena Hofbauer','Manager','Manager','monthly','','','3400','','2023-01-15','Organised;Great with clients','Overbooks the calendar','Become operations director'],
    ['Mateo Silva','Detailer','Staff','hourly','24','','','Paint Correction;Polishing;Ceramic Coating;Headlight Restoration','2022-06-01','Best polisher in the team;Calm','Slow on simple washes','Certified PPF installer'],
    ['Jonas Eder','Technician','Staff','hourly','26','','','Window Tinting;PDR (Paintless Dent Repair)','2023-04-10','Precise;Handles PPF','Late on Mondays','Master PPF trainer'],
    ['Aleksandr Morozov','Detailer','Staff','daily','','190','','Ceramic Coating;Polishing;Waxing','2023-09-01','Fast;Reliable','Messy workstation','Learn PPF'],
    ['Sara Novak','Detailer','Staff','hourly','21','','','Interior Cleaning;Leather Treatment;Steam Cleaning','2024-02-01','Interior perfection;Friendly','Shy with VIP clients','Leather repair course'],
    ['Emir Kaya','Car Washer','Staff','hourly','16','','','Waxing;Steam Cleaning','2024-07-15','Energetic;Punctual','Inexperienced with coatings','Become detailer'],
    ['Nina Brandl','Receptionist','Staff','monthly','','','2300','','2024-05-01','Warm welcome;Multilingual (DE/EN/RU)','Forgets to log payments','Move into marketing']
  ];

  -- warehouse: name | category | qty | unit | min | cost | supplier
  w text[][] := ARRAY[
    ['Snow foam (Gyeon Foam)','Wash Liquids','18','liters','10','9.80','Gyeon Austria'],
    ['pH-neutral shampoo','Wash Liquids','12','liters','8','11.50','Koch-Chemie'],
    ['Iron remover','Wash Liquids','6','liters','6','16.90','CarPro'],
    ['APC all-purpose cleaner','Wash Liquids','25','liters','10','5.40','Koch-Chemie'],
    ['Heavy cut compound','Polishing Pads','3','pcs','4','34.00','Rupes'],
    ['Finishing polish','Polishing Pads','5','pcs','4','29.00','Rupes'],
    ['Microfibre cutting pads 125mm','Polishing Pads','14','pcs','12','8.50','Rupes'],
    ['Foam finishing pads 150mm','Polishing Pads','9','pcs','10','7.90','Lake Country'],
    ['Detailing brushes set','Brushes','6','pcs','3','24.00','Detail Factory'],
    ['Wheel woolies','Brushes','4','pcs','3','19.00','Wheel Woolies'],
    ['Ceramic coating 9H (50ml)','Wax & Sealants','7','pcs','5','89.00','Gyeon Austria'],
    ['Ceramic coating 5y kit','Wax & Sealants','2','pcs','3','149.00','Gtechniq'],
    ['Spray sealant','Wax & Sealants','11','pcs','6','22.00','Gyeon Austria'],
    ['Carnauba paste wax','Wax & Sealants','3','pcs','2','65.00','Swissvax'],
    ['Quick detailer','Detailing Sprays','14','liters','6','12.00','CarPro'],
    ['Leather cleaner','Detailing Sprays','4','liters','4','24.00','Colourlock'],
    ['Leather conditioner','Detailing Sprays','2','liters','3','31.00','Colourlock'],
    ['Glass cleaner','Detailing Sprays','9','liters','5','8.50','Koch-Chemie'],
    ['Plush microfibre towels','Cleaning Cloths','120','pcs','80','3.20','The Rag Company'],
    ['Drying towels (large)','Cleaning Cloths','16','pcs','12','18.00','The Rag Company'],
    ['PPF roll (XPEL Ultimate, 152cm)','Tools & Equipment','14','meters','15','78.00','XPEL Europe'],
    ['Window tint film (ceramic)','Tools & Equipment','22','meters','10','21.00','3M'],
    ['Steam cleaner (Kärcher SG 4/4)','Tools & Equipment','2','pcs','1','1890.00','Kärcher'],
    ['Dual-action polisher (Rupes LHR15)','Tools & Equipment','4','pcs','2','420.00','Rupes'],
    ['Nitrile gloves (box)','Other','8','pcs','10','9.00','Würth']
  ];
BEGIN
  IF org IS NULL THEN RAISE EXCEPTION 'No organization yet — sign up in the app first'; END IF;
  PERFORM setseed(0.42);

  -- clean previous demo data of this organization
  DELETE FROM payments WHERE org_id = org;
  DELETE FROM appointments WHERE org_id = org;
  DELETE FROM shifts WHERE org_id = org;
  DELETE FROM client_cards WHERE org_id = org;
  DELETE FROM client_certificates WHERE org_id = org;
  DELETE FROM client_visits_archive WHERE org_id = org;
  DELETE FROM vehicles WHERE org_id = org;
  DELETE FROM clients WHERE org_id = org;
  DELETE FROM services WHERE org_id = org;
  DELETE FROM staff WHERE org_id = org;
  DELETE FROM warehouse_items WHERE org_id = org;
  DELETE FROM stocktakings WHERE org_id = org;

  UPDATE organizations SET name = 'Rekordo Demo · Detailing Wien' WHERE id = org;

  -- staff
  FOR i IN 1..array_length(e, 1) LOOP
    INSERT INTO staff (org_id, name, email, phone, job_position, position, role, payment_type,
                       hourly_rate, daily_rate, monthly_salary, skills, date_of_employment,
                       personality_traits_positive, personality_traits_negative, ambitions, address)
    VALUES (org, e[i][1], lower(split_part(e[i][1],' ',1)) || '@rekordo-demo.at',
            '+43 660 ' || (1000000 + i * 734211 % 8999999)::text,
            e[i][2], e[i][2], e[i][3], e[i][4],
            NULLIF(e[i][5],'')::numeric, NULLIF(e[i][6],'')::numeric, NULLIF(e[i][7],'')::numeric,
            NULLIF(string_to_array(e[i][8], ';'), '{}'), e[i][9]::date,
            string_to_array(e[i][10], ';'), string_to_array(e[i][11], ';'), e[i][12], 'Wien')
    RETURNING id INTO stid;
    staff_ids := array_append(staff_ids, stid);
    IF e[i][2] IN ('Detailer','Technician','Car Washer') THEN detailer_ids := array_append(detailer_ids, stid); END IF;
  END LOOP;

  -- services
  FOR i IN 1..array_length(s, 1) LOOP
    INSERT INTO services (org_id, name, category, price, duration_minutes, description, materials, cost_breakdown, step_instructions)
    VALUES (org, s[i][1], s[i][2], s[i][3]::numeric, s[i][4]::int, s[i][5],
            jsonb_build_array(
              jsonb_build_object('name','Microfibre towels','quantity','6 pcs','unit_cost',3.2,'total_cost',19.2),
              jsonb_build_object('name','Chemicals','quantity','set','unit_cost',round(s[i][3]::numeric*0.06,2),'total_cost',round(s[i][3]::numeric*0.06,2))),
            jsonb_build_object('material_cost', round(s[i][3]::numeric*0.06 + 19.2, 2),
                               'labor_cost',   round(s[i][4]::numeric/60*24, 2),
                               'overhead',     round(s[i][3]::numeric*0.10, 2),
                               'total_cost',   round(s[i][3]::numeric*0.16 + 19.2 + s[i][4]::numeric/60*24, 2),
                               'profit_margin',round(s[i][3]::numeric*0.84 - 19.2 - s[i][4]::numeric/60*24, 2)),
            '1. Inspect and photograph the car' || chr(10) || '2. Prepare and protect sensitive areas' || chr(10) ||
            '3. Perform: ' || s[i][5] || chr(10) || '4. Quality check under inspection lights' || chr(10) || '5. After photos, handover');
  END LOOP;

  -- clients
  FOR i IN 1..array_length(c, 1) LOOP
    INSERT INTO clients (org_id, customer_id, name, phone, email, nationality, city, communication_language, occupation,
                         hobbies, interests, favorite_coffee, favorite_tea, favorite_water, preferred_music,
                         preferred_temperature, preferred_time, messenger_app, messenger_username, tags, special_notes,
                         car_delivery_time, payment_preferences, created_at)
    VALUES (org, 'RK-' || lpad(i::text, 4, '0'), c[i][1], c[i][2],
            lower(translate(split_part(c[i][1],' ',1) || '.' || split_part(c[i][1],' ',2), 'ćéšžäöüß', 'ceszaous')) || '@example.com',
            c[i][3], c[i][4], c[i][5], c[i][6],
            string_to_array(c[i][7], ';'), string_to_array(c[i][8], ';'), c[i][9], NULLIF(c[i][10],'—'), c[i][11], c[i][12],
            c[i][13] || ' °C', c[i][14], c[i][15], '@' || lower(split_part(c[i][1],' ',1)) || (10 + i)::text,
            string_to_array(c[i][16], ';'), NULLIF(c[i][17], ''),
            CASE WHEN i % 3 = 0 THEN '17:00–18:00' WHEN i % 3 = 1 THEN 'Same day' ELSE 'Next morning' END,
            CASE WHEN i % 4 = 0 THEN 'cash' WHEN i % 4 = 3 THEN 'online' ELSE 'card' END,
            now() - ((400 - i * 9) || ' days')::interval)
    RETURNING id INTO cid;
    client_ids := array_append(client_ids, cid);
  END LOOP;

  -- vehicles
  FOR i IN 1..array_length(v, 1) LOOP
    INSERT INTO vehicles (org_id, owner_id, brand, model, year, color, license_plate, vin, mileage, fuel_type,
                          transmission, body_protection)
    VALUES (org, client_ids[v[i][1]::int], v[i][2], v[i][3], v[i][4]::int, v[i][5], plates[i],
            upper(substr(md5(v[i][3] || i), 1, 17)),
            CASE WHEN v[i][4]::int < 2000 THEN 40000 + i * 1300 ELSE 1500 + (i * 2731) % 38000 END,
            CASE WHEN v[i][3] ~* '(taycan|tesla|e-tron|spectre|polestar|model s)' THEN 'Electric'
                 WHEN v[i][3] ~* '(SF90|Revuelto|XC90)' THEN 'Hybrid'
                 WHEN v[i][3] ~* '(400d|Sprinter|V-Class)' THEN 'Diesel' ELSE 'Petrol' END,
            CASE WHEN v[i][4]::int < 2000 THEN 'Manual' ELSE 'Automatic' END,
            v[i][6]);
  END LOOP;

  -- appointments: ~110 days of history + 14 days ahead
  FOR k IN -110..14 LOOP
    d := date_trunc('day', now()) + (k || ' days')::interval;
    CONTINUE WHEN extract(isodow FROM d) = 7;                 -- closed on Sunday
    n := CASE WHEN extract(isodow FROM d) = 6 THEN 2 ELSE 2 + floor(random() * 3)::int END;
    IF k > 0 THEN n := greatest(1, n - 1); END IF;            -- future is a bit emptier
    FOR j IN 1..n LOOP
      SELECT id, owner_id INTO vid, cid FROM vehicles WHERE org_id = org ORDER BY random() LIMIT 1;
      IF random() < 0.6 THEN   -- mostly washes and interior, sometimes big protection jobs
        SELECT * INTO svc FROM services WHERE org_id = org AND price < 600 ORDER BY random() LIMIT 1;
      ELSE
        SELECT * INTO svc FROM services WHERE org_id = org ORDER BY random() LIMIT 1;
      END IF;
      sid := detailer_ids[1 + floor(random() * array_length(detailer_ids, 1))::int];
      d := date_trunc('day', now()) + (k || ' days')::interval + ((8 + (j - 1) * 3 + floor(random()*2)::int) || ' hours')::interval;
      disc := COALESCE((SELECT discount_percentage FROM client_cards WHERE client_id = cid), 0);
      amt := round(svc.price * (1 - disc / 100.0), 2);
      st := CASE WHEN k < 0 THEN (CASE WHEN random() < 0.06 THEN 'canceled' ELSE 'completed' END)
                 WHEN k = 0 THEN 'scheduled' ELSE 'scheduled' END;
      rd := CASE WHEN st = 'completed' THEN 'completed'
                 WHEN k = 0 AND j = 1 THEN 'ready_for_pickup'
                 WHEN k = 0 AND j = 2 THEN 'in_progress'
                 ELSE 'not_started' END;
      INSERT INTO appointments (org_id, client_id, vehicle_id, service_id, staff_id, service_type,
                                scheduled_date, start_time, end_time, status, readiness_status,
                                estimated_cost, actual_cost, price, payment_method, car_protection,
                                special_instructions, created_at)
      VALUES (org, cid, vid, svc.id, sid, svc.name, d, d, d + (svc.duration_minutes || ' minutes')::interval,
              st, rd, svc.price, CASE WHEN st = 'completed' THEN amt END, amt,
              CASE WHEN random() < 0.62 THEN 'card' WHEN random() < 0.6 THEN 'cash' WHEN random() < 0.5 THEN 'online' ELSE 'gift' END,
              (SELECT body_protection FROM vehicles WHERE id = vid),
              CASE floor(random() * 6)::int WHEN 0 THEN 'Client waits in lounge — serve favourite drink'
                   WHEN 1 THEN 'Pickup & delivery by our driver' WHEN 2 THEN 'Send before/after photos via messenger' ELSE NULL END,
              d - interval '5 days')
      RETURNING id INTO aid;
      IF st = 'completed' THEN
        INSERT INTO payments (org_id, appointment_id, amount, payment_method, payment_date)
        SELECT org, aid, amt, a.payment_method, d + (svc.duration_minutes || ' minutes')::interval
        FROM appointments a WHERE a.id = aid;
      END IF;
    END LOOP;
  END LOOP;

  -- loyalty cards: best clients get Superior / Black / Silver
  INSERT INTO client_cards (org_id, client_id, card_type, discount_percentage)
  SELECT org, client_id,
         CASE WHEN r <= 3 THEN 'superior' WHEN r <= 8 THEN 'black' ELSE 'silver' END,
         CASE WHEN r <= 3 THEN 20 WHEN r <= 8 THEN 10 ELSE 5 END
  FROM (SELECT a.client_id, row_number() OVER (ORDER BY sum(p.amount) DESC) r
        FROM payments p JOIN appointments a ON a.id = p.appointment_id
        WHERE p.org_id = org GROUP BY a.client_id) t
  WHERE r <= 14;

  -- gift certificates
  INSERT INTO client_certificates (org_id, client_id, certificate_number, amount, appointments) VALUES
    (org, client_ids[6],  'GC-2026-0012', 500,  1),
    (org, client_ids[15], 'GC-2026-0019', 1000, 2),
    (org, client_ids[21], 'GC-2026-0023', 250,  0),
    (org, client_ids[27], 'GC-2026-0031', 1500, 3),
    (org, client_ids[10], 'GC-2026-0034', 300,  0),
    (org, client_ids[2],  'GC-2026-0040', 2000, 1);

  -- visits from the paper notebook era (before Rekordo)
  FOR i IN 1..60 LOOP
    SELECT * INTO svc FROM services WHERE org_id = org AND price < 1500 ORDER BY random() LIMIT 1;
    INSERT INTO client_visits_archive (org_id, client_id, visit_date, service_type, cost)
    VALUES (org, client_ids[1 + floor(random() * 30)::int],
            now() - ((130 + floor(random() * 420))::int || ' days')::interval, svc.name, svc.price);
  END LOOP;

  -- shifts: last 4 weeks + next 2 weeks, Mon–Sat
  FOR k IN -28..14 LOOP
    d := date_trunc('day', now()) + (k || ' days')::interval;
    CONTINUE WHEN extract(isodow FROM d) = 7;
    FOR i IN 1..array_length(staff_ids, 1) LOOP
      CONTINUE WHEN i = 1 AND random() < 0.4;                                   -- owner not every day
      CONTINUE WHEN extract(isodow FROM d) = 6 AND i IN (2, 6, 8) ;             -- Saturday skeleton crew
      CONTINUE WHEN random() < 0.12;                                            -- days off
      INSERT INTO shifts (org_id, staff_id, shift_date, start_time, end_time)
      VALUES (org, staff_ids[i], d::date,
              CASE WHEN i = 8 THEN time '09:00' WHEN i % 2 = 0 THEN time '08:00' ELSE time '10:00' END,
              CASE WHEN extract(isodow FROM d) = 6 THEN time '15:00'
                   WHEN i % 2 = 0 THEN time '17:00' ELSE time '19:00' END);
    END LOOP;
  END LOOP;

  -- warehouse
  FOR i IN 1..array_length(w, 1) LOOP
    INSERT INTO warehouse_items (org_id, name, category, quantity, unit, min_stock_level, low_stock_at, cost_per_unit, supplier)
    VALUES (org, w[i][1], w[i][2], w[i][3]::int, w[i][4], w[i][5]::int, w[i][5]::int, w[i][6]::numeric, w[i][7]);
  END LOOP;

  RAISE NOTICE 'Demo data ready for %', org;
END $$;

SELECT (SELECT count(*) FROM staff) AS staff, (SELECT count(*) FROM services) AS services,
       (SELECT count(*) FROM clients) AS clients, (SELECT count(*) FROM vehicles) AS vehicles,
       (SELECT count(*) FROM appointments) AS appointments, (SELECT count(*) FROM payments) AS payments,
       (SELECT sum(amount) FROM payments) AS revenue, (SELECT count(*) FROM client_cards) AS cards,
       (SELECT count(*) FROM shifts) AS shifts, (SELECT count(*) FROM warehouse_items) AS stock_items;
