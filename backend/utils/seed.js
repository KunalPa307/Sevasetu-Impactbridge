const bcrypt = require('bcryptjs');
const db = require('../config/db');

function seedIfEmpty() {
  const existing = db.get('SELECT COUNT(*) AS cnt FROM users');
  if (existing && existing.cnt > 0) {
    return { seeded: false, message: 'Database already populated' };
  }

  const passwordHash = bcrypt.hashSync('SevaSetu@2026', 10);

  db.transaction(() => {
    // 1. Users (all 5 roles)
    const users = [
      ['Aarav Kulkarni', 'admin@sevasetu.org', passwordHash, 'super_admin', '+91-9820000001', 'Mumbai', 'Maharashtra', 'en'],
      ['Meera Deshmukh', 'ngo.vidya@sevasetu.org', passwordHash, 'ngo_admin', '+91-9820000002', 'Pune', 'Maharashtra', 'mr'],
      ['Dr. Arjun Nair', 'ngo.swasthya@sevasetu.org', passwordHash, 'ngo_admin', '+91-9820000003', 'Bengaluru', 'Karnataka', 'en'],
      ['Kavita Sharma', 'ngo.harit@sevasetu.org', passwordHash, 'ngo_admin', '+91-9820000004', 'Jaipur', 'Rajasthan', 'hi'],
      ['Rohan Verma', 'ngo.asha@sevasetu.org', passwordHash, 'ngo_admin', '+91-9820000005', 'Ahmedabad', 'Gujarat', 'gu'],
      ['Ananya Iyer', 'donor@sevasetu.org', passwordHash, 'donor', '+91-9820000006', 'Mumbai', 'Maharashtra', 'en'],
      ['Siddharth Patel', 'volunteer@sevasetu.org', passwordHash, 'volunteer', '+91-9820000007', 'Pune', 'Maharashtra', 'en'],
      ['Divya Menon', 'volunteer.divya@sevasetu.org', passwordHash, 'volunteer', '+91-9820000009', 'Kochi', 'Kerala', 'en'],
      ['Karthik Subramanian', 'volunteer.karthik@sevasetu.org', passwordHash, 'volunteer', '+91-9820000010', 'Chennai', 'Tamil Nadu', 'ta'],
      ['Sunita Pawar', 'beneficiary@sevasetu.org', passwordHash, 'beneficiary', '+91-9820000008', 'Nashik', 'Maharashtra', 'mr']
    ];

    const userIds = {};
    for (const u of users) {
      const res = db.run(
        'INSERT INTO users (name, email, password_hash, role, phone, city, state, preferred_language) VALUES (?,?,?,?,?,?,?,?)',
        u
      );
      userIds[u[1]] = res.lastInsertRowid;
    }

    // 2. NGOs (diverse verification statuses & Indian locations)
    const ngos = [
      {
        owner: userIds['ngo.vidya@sevasetu.org'],
        name: 'VidyaSetu Shikshan Sanstha',
        slug: 'vidyasetu-shikshan-sanstha',
        tagline: 'Digital classrooms and foundational literacy for rural Maharashtra',
        mission: 'Bridging rural learning gaps with verified community learning centres, solar-powered study kits, and bilingual STEM mentoring.',
        cause_category: 'Education',
        registration_number: 'MH/PUNE/2018/004192',
        darpan_id: 'MH/2019/0248811',
        mca_cin: 'U85300MH2018NPL314002',
        pan_80g_status: '12A & 80G Registered (Number Verified on Portal)',
        verification_status: 'Verified',
        last_reviewed_at: '2026-11-18T10:30:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'Society Registration Certificate, 12A/80G certificate, and audited FY25-26 statement verified against submitted files.',
        government_sync_status: 'Public Reference Linked (NGO Darpan)',
        city: 'Pune',
        state: 'Maharashtra',
        address: '42 Shivajinagar Civic Road, Pune 411005',
        latitude: 18.5204,
        longitude: 73.8567,
        founded_year: 2018,
        website: 'https://vidyasetu.example.org',
        contact_email: 'contact@vidyasetu.example.org',
        contact_phone: '+91-20-25530192',
        upi_id: 'vidyasetu.edu@okicici',
        annual_budget_inr: 4250000
      },
      {
        owner: userIds['ngo.swasthya@sevasetu.org'],
        name: 'SwasthyaCare Mobile Clinics',
        slug: 'swasthyacare-mobile-clinics',
        tagline: 'Primary healthcare & maternal screening for underserved settlements',
        mission: 'Deploying mobile diagnostic vans, anaemia screening camps, and essential medicines across peri-urban and tribal belts.',
        cause_category: 'Healthcare',
        registration_number: 'KA/BLR/2016/091204',
        darpan_id: 'KA/2017/0182904',
        mca_cin: 'U85100KA2016NPL098112',
        pan_80g_status: '12A & 80G Active',
        verification_status: 'Verified',
        last_reviewed_at: '2026-11-22T14:15:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'Trust deed, clinical camp permits, and FY25-26 utilisation audit reviewed.',
        government_sync_status: 'Public Reference Linked (NGO Darpan)',
        city: 'Bengaluru',
        state: 'Karnataka',
        address: '19 Indiranagar 12th Main, Bengaluru 560038',
        latitude: 12.9716,
        longitude: 77.5946,
        founded_year: 2016,
        website: 'https://swasthyacare.example.org',
        contact_email: 'care@swasthyacare.example.org',
        contact_phone: '+91-80-41129800',
        upi_id: 'swasthyacare@ybl',
        annual_budget_inr: 6800000
      },
      {
        owner: userIds['ngo.harit@sevasetu.org'],
        name: 'HaritGram Watershed & Livelihoods',
        slug: 'haritgram-watershed-livelihoods',
        tagline: 'Community check-dams, afforestation, and women self-help collectives',
        mission: 'Restoring arid micro-watersheds while supporting women-led native seed banks and climate-resilient livelihoods.',
        cause_category: 'Environment',
        registration_number: 'RJ/JPR/2021/008741',
        darpan_id: 'RJ/2022/0310945',
        mca_cin: 'Pending',
        pan_80g_status: '12A Provisional',
        verification_status: 'Pending Review',
        last_reviewed_at: '2026-11-29T09:00:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'Registration document uploaded; awaiting admin verification of latest bank statement.',
        government_sync_status: 'Unverified (External Link Only)',
        city: 'Jaipur',
        state: 'Rajasthan',
        address: '88 Bapu Nagar Link Road, Jaipur 302015',
        latitude: 26.9124,
        longitude: 75.7873,
        founded_year: 2021,
        website: 'https://haritgram.example.org',
        contact_email: 'hello@haritgram.example.org',
        contact_phone: '+91-141-2704411',
        upi_id: 'haritgram.trust@sbi',
        annual_budget_inr: 1950000
      },
      {
        owner: userIds['ngo.asha@sevasetu.org'],
        name: 'Asha Annapurna & Relief Network',
        slug: 'asha-annapurna-relief-network',
        tagline: 'Rapid community kitchens, dry ration kits, and flood relief logistics',
        mission: 'Providing dignified emergency food parcels, temporary shelter kits, and rapid disaster volunteer response across western India.',
        cause_category: 'Disaster relief',
        registration_number: 'GJ/AMD/2015/003319',
        darpan_id: 'GJ/2018/0199321',
        mca_cin: 'U91990GJ2015NPL084209',
        pan_80g_status: '12A & 80G Active',
        verification_status: 'Verified',
        last_reviewed_at: '2026-11-10T16:40:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'All statutory documents and disaster relief MOUs verified by Super Admin.',
        government_sync_status: 'Public Reference Linked (NGO Darpan)',
        city: 'Ahmedabad',
        state: 'Gujarat',
        address: '14 Navrangpura Heritage Lane, Ahmedabad 380009',
        latitude: 23.0225,
        longitude: 72.5714,
        founded_year: 2015,
        website: 'https://ashaannapurna.example.org',
        contact_email: 'relief@ashaannapurna.example.org',
        contact_phone: '+91-79-26401188',
        upi_id: 'asharelief@hdfcbank',
        annual_budget_inr: 5100000
      },
      {
        owner: userIds['ngo.vidya@sevasetu.org'],
        name: 'ShaktiUday Women Skill Collective',
        slug: 'shaktiuday-women-skill-collective',
        tagline: 'Vocational tailoring, digital bookkeeping, and micro-enterprise support',
        mission: 'Empowering single mothers and rural women artisans with market-linked vocational training and financial literacy.',
        cause_category: 'Women empowerment',
        registration_number: 'MH/MUM/2020/011890',
        darpan_id: 'MH/2021/0294410',
        mca_cin: '',
        pan_80g_status: 'Renewal In Progress',
        verification_status: 'Additional Information Required',
        last_reviewed_at: '2026-11-26T11:20:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'Requested clearer scan of board resolution and updated FY25-26 Form 10B.',
        government_sync_status: 'Unverified (External Link Only)',
        city: 'Mumbai',
        state: 'Maharashtra',
        address: '71 Dadar West Community Centre, Mumbai 400028',
        latitude: 19.0760,
        longitude: 72.8777,
        founded_year: 2020,
        website: 'https://shaktiuday.example.org',
        contact_email: 'team@shaktiuday.example.org',
        contact_phone: '+91-22-24305522',
        upi_id: 'shaktiuday@okaxis',
        annual_budget_inr: 2400000
      },
      {
        owner: userIds['ngo.swasthya@sevasetu.org'],
        name: 'PraniMitra Animal Shelter Trust',
        slug: 'pranimitra-animal-shelter-trust',
        tagline: 'Street animal rescue, vaccination drives, and humane rehabilitation',
        mission: 'Operating a 24-kennel trauma care centre, anti-rabies vaccination camps, and community adoption awareness.',
        cause_category: 'Animal welfare',
        registration_number: 'DL/DEL/2019/007512',
        darpan_id: 'DL/2020/0261190',
        mca_cin: '',
        pan_80g_status: '12A Verified',
        verification_status: 'Verified',
        last_reviewed_at: '2026-11-05T13:05:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'Animal Welfare Board registration & trust deed verified.',
        government_sync_status: 'Public Reference Linked (NGO Darpan)',
        city: 'New Delhi',
        state: 'Delhi',
        address: '5 Vasant Kunj Institutional Area, New Delhi 110070',
        latitude: 28.6139,
        longitude: 77.2090,
        founded_year: 2019,
        website: 'https://pranimitra.example.org',
        contact_email: 'rescue@pranimitra.example.org',
        contact_phone: '+91-11-26138899',
        upi_id: 'pranimitra@paytm',
        annual_budget_inr: 3100000
      },
      {
        owner: userIds['ngo.vidya@sevasetu.org'],
        name: 'Kaveri Coastal Child Welfare Society',
        slug: 'kaveri-coastal-child-welfare',
        tagline: 'After-school nutrition, coastal safety, and scholarships in Tamil Nadu',
        mission: 'Supporting fisherfolk children with bridge schooling, mid-day nutrition packs, and cyclone preparedness.',
        cause_category: 'Child welfare',
        registration_number: 'TN/CHN/2017/005811',
        darpan_id: 'TN/2018/0219901',
        mca_cin: '',
        pan_80g_status: '12A & 80G Active',
        verification_status: 'Verified',
        last_reviewed_at: '2026-11-19T11:10:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'TN Society cert and audited FY25-26 statement verified.',
        government_sync_status: 'Public Reference Linked (NGO Darpan)',
        city: 'Chennai',
        state: 'Tamil Nadu',
        address: '28 Besant Nagar 4th Avenue, Chennai 600090',
        latitude: 13.0827,
        longitude: 80.2707,
        founded_year: 2017,
        website: 'https://kaverichild.example.org',
        contact_email: 'hello@kaverichild.example.org',
        contact_phone: '+91-44-24912200',
        upi_id: 'kaverichild@okhdfcbank',
        annual_budget_inr: 2900000
      },
      {
        owner: userIds['ngo.swasthya@sevasetu.org'],
        name: 'Brahmaputra Rural Resilience Foundation',
        slug: 'brahmaputra-rural-resilience',
        tagline: 'Flood-resilient sanitation, clean water filters, and river-island clinics',
        mission: 'Delivering biosand water filters and solar medical boats across Majuli and Kamrup rural clusters.',
        cause_category: 'Rural development',
        registration_number: 'AS/GHY/2019/002488',
        darpan_id: 'AS/2020/0257740',
        mca_cin: '',
        pan_80g_status: '12A Active',
        verification_status: 'Verified',
        last_reviewed_at: '2026-11-24T15:00:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'Assam Societies registration and field permits verified.',
        government_sync_status: 'Public Reference Linked (NGO Darpan)',
        city: 'Guwahati',
        state: 'Assam',
        address: '12 Zoo Road Tiniali, Guwahati 781024',
        latitude: 26.1445,
        longitude: 91.7362,
        founded_year: 2019,
        website: 'https://brahmaputraresilience.example.org',
        contact_email: 'team@brahmaputraresilience.example.org',
        contact_phone: '+91-361-2450011',
        upi_id: 'brahmaputra.ngo@sbi',
        annual_budget_inr: 3750000
      },
      {
        owner: userIds['ngo.harit@sevasetu.org'],
        name: 'Utkal Gramin Food & Shelter Mission',
        slug: 'utkal-gramin-food-shelter',
        tagline: 'Community grain banks and cyclone shelter upkeep in coastal Odisha',
        mission: 'Operating village grain banks and solar-lit emergency shelters across Puri and Kendrapara.',
        cause_category: 'Food distribution',
        registration_number: 'OD/BBS/2020/006120',
        darpan_id: 'OD/2021/0284003',
        mca_cin: '',
        pan_80g_status: '12A Provisional',
        verification_status: 'Verified',
        last_reviewed_at: '2026-11-21T10:00:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'Verified registration and grain bank logs.',
        government_sync_status: 'Public Reference Linked (NGO Darpan)',
        city: 'Bhubaneswar',
        state: 'Odisha',
        address: '33 Saheed Nagar, Bhubaneswar 751007',
        latitude: 20.2961,
        longitude: 85.8245,
        founded_year: 2020,
        website: 'https://utkalmission.example.org',
        contact_email: 'care@utkalmission.example.org',
        contact_phone: '+91-674-2541199',
        upi_id: 'utkalgramin@ybl',
        annual_budget_inr: 2250000
      },
      {
        owner: userIds['ngo.asha@sevasetu.org'],
        name: 'Ganga Swachhata & Youth Skills Trust',
        slug: 'ganga-swachhata-youth-skills',
        tagline: 'Riverbank waste recovery and green-tech vocational labs in UP',
        mission: 'Training rural youth in solar repair while running zero-plastic ghat cleanup drives in Varanasi.',
        cause_category: 'Environment',
        registration_number: 'UP/VNS/2022/009412',
        darpan_id: 'UP/2023/0331209',
        mca_cin: '',
        pan_80g_status: 'Applied',
        verification_status: 'Pending Review',
        last_reviewed_at: '2026-11-30T12:00:00Z',
        last_reviewed_by: userIds['admin@sevasetu.org'],
        review_notes: 'Registration docs received; under review.',
        government_sync_status: 'Unverified (External Link Only)',
        city: 'Varanasi',
        state: 'Uttar Pradesh',
        address: '9 Lanka Road, Varanasi 221005',
        latitude: 25.3176,
        longitude: 82.9739,
        founded_year: 2022,
        website: 'https://gangaswachhata.example.org',
        contact_email: 'info@gangaswachhata.example.org',
        contact_phone: '+91-542-2367700',
        upi_id: 'gangaswachhata@okaxis',
        annual_budget_inr: 1800000
      }
    ];

    const ngoIds = [];
    for (let idx = 0; idx < ngos.length; idx++) {
      const n = ngos[idx];
      const progPct = [87, 89, 84, 90, 82, 86, 88, 85, 89, 83][idx % 10];
      const adminPct = [9, 7, 11, 7, 12, 9, 8, 10, 8, 12][idx % 10];
      const fundPct = 100 - progPct - adminPct;
      const leadership = [
        { name: 'Managing Trustee', role: 'Board Chairperson', note: `Serving since ${n.founded_year || 2019}` },
        { name: 'Programme Director', role: 'Field Operations Lead', note: `${n.cause_category} initiatives` },
        { name: 'Independent Treasurer', role: 'Finance & Audit Signatory', note: 'Reviews monthly bills & Form 10B' }
      ];
      const res = db.run(
        `INSERT INTO ngos (owner_user_id, name, slug, tagline, mission, cause_category, registration_number, darpan_id, mca_cin,
          pan_80g_status, verification_status, last_reviewed_at, last_reviewed_by, review_notes, government_sync_status,
          city, state, address, latitude, longitude, founded_year, website, contact_email, contact_phone, upi_id, annual_budget_inr,
          program_allocation_pct, admin_overhead_pct, fundraising_pct, leadership_json)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [n.owner, n.name, n.slug, n.tagline, n.mission, n.cause_category, n.registration_number, n.darpan_id, n.mca_cin,
          n.pan_80g_status, n.verification_status, n.last_reviewed_at, n.last_reviewed_by, n.review_notes, n.government_sync_status,
          n.city, n.state, n.address, n.latitude, n.longitude, n.founded_year, n.website, n.contact_email, n.contact_phone, n.upi_id, n.annual_budget_inr,
          progPct, adminPct, fundPct, JSON.stringify(leadership)]
      );
      ngoIds.push(res.lastInsertRowid);
    }

    // 3. NGO Documents & Verification History
    const docSamples = [
      [ngoIds[0], 'Registration Certificate', 'Maharashtra Societies Registration Cert (2018)', '/assets/docs/sample-disclosure.pdf', 'Approved', 'Matches public charity commissioner record.', userIds['ngo.vidya@sevasetu.org']],
      [ngoIds[0], '80G / 12A Certificate', 'Income Tax 12A & 80G Renewal Order', '/assets/docs/sample-disclosure.pdf', 'Approved', 'Valid through FY27.', userIds['ngo.vidya@sevasetu.org']],
      [ngoIds[1], 'Trust Deed', 'Karnataka Public Charitable Trust Deed', '/assets/docs/sample-disclosure.pdf', 'Approved', 'Verified by compliance admin.', userIds['ngo.swasthya@sevasetu.org']],
      [ngoIds[2], 'Registration Certificate', 'Rajasthan Trust Registration Upload', '/assets/docs/sample-disclosure.pdf', 'Pending Review', 'In queue for admin check.', userIds['ngo.harit@sevasetu.org']],
      [ngoIds[3], 'Disaster MOU', 'Gujarat State Relief Coordination Letter', '/assets/docs/sample-disclosure.pdf', 'Approved', 'Verified.', userIds['ngo.asha@sevasetu.org']],
      [ngoIds[4], 'Audit Statement', 'Form 10B Scan', '/assets/docs/sample-disclosure.pdf', 'Needs Clarification', 'Page 2 blurry; please re-upload.', userIds['ngo.vidya@sevasetu.org']]
    ];
    for (const d of docSamples) {
      db.run(
        `INSERT INTO ngo_documents (ngo_id, doc_type, title, file_path, original_name, mime_type, file_size, review_status, reviewer_notes, uploaded_by)
         VALUES (?,?,?,?, 'document.pdf', 'application/pdf', 245120, ?,?,?)`,
        d
      );
    }

    const verifHist = [
      [ngoIds[0], 'Pending Review', 'Verified', 'All registration and 12A/80G certificates verified.', userIds['admin@sevasetu.org']],
      [ngoIds[1], 'Pending Review', 'Verified', 'Clinical camp licenses and trust deed verified.', userIds['admin@sevasetu.org']],
      [ngoIds[2], 'Not Submitted', 'Pending Review', 'Initial submission received for compliance check.', userIds['ngo.harit@sevasetu.org']],
      [ngoIds[4], 'Pending Review', 'Additional Information Required', 'Requested legible Form 10B and board resolution.', userIds['admin@sevasetu.org']]
    ];
    for (const v of verifHist) {
      db.run('INSERT INTO verification_history (ngo_id, previous_status, new_status, notes, reviewed_by) VALUES (?,?,?,?,?)', v);
    }

    // 4. Campaigns
    const campaigns = [
      [ngoIds[0], 'Solar Smart-Kits for 40 Rural ZP Schools', 'Equipping 40 rural Zilla Parishad classrooms in Pune & Nashik districts with bilingual Marathi-English learning tablets, solar battery banks, and teacher training.', 'Education', 500000, 345000, 1200, 840, 4, '2026-09-01', '2027-01-31', '1,200 students in Grades 4–8 across Velhe, Bhor, and Igatpuri blocks', 'Pune', 'Maharashtra', 'Active', 1],
      [ngoIds[1], 'Mobile Maternal & Anaemia Screening Vans', 'Running 24 weekly diagnostic camps with haemoglobin testing, prenatal consultations, and iron-folic supplements for daily-wage families.', 'Healthcare', 750000, 520000, 2000, 1460, 6, '2026-08-15', '2027-02-28', 'Expectant mothers and adolescent girls in Bengaluru peri-urban settlements', 'Bengaluru', 'Karnataka', 'Active', 1],
      [ngoIds[3], 'Zero-Hunger Ration & Emergency Meal Kits', 'Delivering 15-day fortified dry ration kits and clean drinking water filters to flood-affected and migrant households.', 'Food distribution', 400000, 312000, 800, 620, 4, '2026-10-01', '2027-01-15', '800 vulnerable daily-wage and flood-displaced families in Kutch & Ahmedabad', 'Ahmedabad', 'Gujarat', 'Active', 1],
      [ngoIds[2], 'Aravalli Check-Dam & Native Seed Nursery', 'Constructing 3 community gabion check-dams and raising 15,000 native saplings with local women farmer groups.', 'Environment', 320000, 118000, 450, 180, 3, '2026-10-10', '2027-03-31', '450 smallholder farming households across 4 villages in Jaipur district', 'Jaipur', 'Rajasthan', 'Active', 0],
      [ngoIds[4], 'Digital Tailoring & Micro-Enterprise Grants', '6-month certified apparel tailoring, UPI digital bookkeeping, and toolkit grants for 80 women entrepreneurs.', 'Women empowerment', 280000, 164000, 80, 52, 3, '2026-09-15', '2027-02-15', '80 women from low-income urban settlements in Dharavi and Dadar', 'Mumbai', 'Maharashtra', 'Active', 0],
      [ngoIds[5], 'Winter Animal Trauma & Anti-Rabies Drive', 'Emergency ambulance rescue, sterilisation, and winter shelter blankets for 600 community dogs across South Delhi.', 'Animal welfare', 250000, 198000, 600, 470, 3, '2026-10-20', '2027-01-20', '600 injured and stray community animals across 12 municipal wards', 'New Delhi', 'Delhi', 'Active', 1],
      [ngoIds[6], 'Coastal Fisherfolk Bridge School & Nutrition', 'After-school STEM tutoring and mid-day nutrition support for 350 coastal children in Chennai & Nagapattinam.', 'Child welfare', 360000, 240000, 350, 260, 4, '2026-09-10', '2027-03-10', '350 school-going children from coastal fishing hamlets', 'Chennai', 'Tamil Nadu', 'Active', 0],
      [ngoIds[7], 'Majuli River-Island Biosand Water Filters', 'Installing 250 household biosand clean drinking water filters across flood-prone river islands in Assam.', 'Rural development', 450000, 290000, 1100, 720, 4, '2026-10-01', '2027-02-28', '1,100 villagers across 5 Majuli char islands', 'Guwahati', 'Assam', 'Active', 0],
      [ngoIds[8], 'Village Grain Bank & Cyclone Shelter Solar Lights', 'Stocking 4 community grain banks and equipping cyclone shelters with solar emergency lighting in Puri.', 'Food distribution', 300000, 215000, 900, 610, 3, '2026-09-20', '2027-02-20', '900 coastal rural households in Puri district', 'Bhubaneswar', 'Odisha', 'Active', 0],
      [ngoIds[9], 'Varanasi Ghat Plastic Recovery & Solar Repair Lab', 'Equipping a youth green-skills lab and deploying riverbank sorting stations across 8 Varanasi ghats.', 'Environment', 275000, 92000, 180, 75, 3, '2026-11-01', '2027-04-30', '180 youth trainees and riverbank sanitation workers', 'Varanasi', 'Uttar Pradesh', 'Active', 0]
    ];

    const campaignIds = [];
    for (const c of campaigns) {
      const res = db.run(
        `INSERT INTO campaigns (ngo_id, title, description, category, target_amount, amount_collected, planned_beneficiaries,
          reported_beneficiaries, planned_activities, start_date, end_date, beneficiary_info, location_city, location_state, status, is_featured)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        c
      );
      campaignIds.push(res.lastInsertRowid);
    }

    // 5. Simulated UPI Donations
    const donations = [
      ['SEVA-UPI-2026-8801', 'RCPT-2026-00101', campaignIds[0], ngoIds[0], userIds['donor@sevasetu.org'], 'Ananya Iyer', 'donor@sevasetu.org', 5000, 'UPI', 'ananya***@okicici', 'Successful', 1, 0, '2026-11-02T10:14:00Z'],
      ['SEVA-UPI-2026-8802', 'RCPT-2026-00102', campaignIds[1], ngoIds[1], userIds['donor@sevasetu.org'], 'Ananya Iyer', 'donor@sevasetu.org', 2500, 'UPI_QR', 'ananya***@okicici', 'Successful', 1, 0, '2026-11-12T15:22:00Z'],
      ['SEVA-UPI-2026-8803', 'RCPT-2026-00103', campaignIds[2], ngoIds[3], userIds['donor@sevasetu.org'], 'Ananya Iyer', 'donor@sevasetu.org', 1000, 'UPI', 'ananya***@okicici', 'Successful', 1, 0, '2026-11-24T09:45:00Z'],
      ['SEVA-UPI-2026-8804', 'RCPT-2026-00104', campaignIds[0], ngoIds[0], null, 'Vikramaditya Joshi', null, 15000, 'UPI_QR', 'vikram***@ybl', 'Successful', 1, 0, '2026-11-27T18:05:00Z'],
      ['SEVA-UPI-2026-8805', 'RCPT-2026-00105', campaignIds[5], ngoIds[5], userIds['donor@sevasetu.org'], 'Ananya Iyer', 'donor@sevasetu.org', 1500, 'UPI', 'ananya***@okicici', 'Pending', 1, 0, '2026-12-01T11:30:00Z']
    ];
    for (const d of donations) {
      db.run(
        `INSERT INTO donations (reference_id, receipt_number, campaign_id, ngo_id, donor_user_id, donor_name, donor_email,
          amount, payment_method, upi_vpa_masked, payment_status, is_simulated, anonymous, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        d
      );
    }

    // 6. Fund Utilisation Reports (distinguishing Self-Reported, Documents Submitted, Admin Reviewed, Independently Audited)
    const utils = [
      [ngoIds[0], campaignIds[0], 'Solar Tablet & Battery Pack Procurement (Batch 1)', 'Equipment & Hardware', 200000, 188500, '2026-11-08', 'SuryaEdu Tech Pvt Ltd (GST Inv #SE-442)', 'Procured 25 solar learning tablets and charging hubs for 18 Velhe ZP schools.', '/assets/docs/sample-disclosure.pdf', 'Independently Audited', 'Approved', 'CA certified voucher and delivery challan matched.', userIds['ngo.vidya@sevasetu.org']],
      [ngoIds[0], campaignIds[0], 'Bilingual Marathi-English Teacher Orientation', 'Training & Logistics', 95000, 82400, '2026-11-20', 'Pune Zilla Shikshan Kendra', 'Conducted 3-day orientation workshop for 44 rural teachers.', '/assets/docs/sample-disclosure.pdf', 'Admin Reviewed', 'Approved', 'Attendance register and venue receipts reviewed.', userIds['ngo.vidya@sevasetu.org']],
      [ngoIds[1], campaignIds[1], 'Mobile Lab Reagents & Iron-Folic Kits', 'Medical Supplies', 320000, 294000, '2026-11-16', 'MedLife Diagnostics Bengaluru', 'Hemoglobin test strips, sterile kits, and 1,500 supplement packs.', '/assets/docs/sample-disclosure.pdf', 'Admin Reviewed', 'Approved', 'Batch invoices verified by compliance officer.', userIds['ngo.swasthya@sevasetu.org']],
      [ngoIds[3], campaignIds[2], 'Fortified Ration & Water Filter Batch', 'Food & Relief Supplies', 240000, 218000, '2026-11-25', 'Gujarat Agro Co-op Supply', '620 family ration kits (rice, dal, oil, ORS, water filter).', '', 'Self-Reported', 'Pending Review', 'Awaiting scanned co-op invoice upload.', userIds['ngo.asha@sevasetu.org']],
      [ngoIds[5], campaignIds[5], 'Veterinary Surgical Consumables & Anti-Rabies Vaccines', 'Veterinary Care', 140000, 126500, '2026-11-28', 'VetCare Pharma Delhi', '600 vaccine doses and post-op dressings.', '/assets/docs/sample-disclosure.pdf', 'Documents Submitted', 'Pending Review', 'Bill uploaded, pending admin check.', userIds['ngo.swasthya@sevasetu.org']],
      [ngoIds[6], campaignIds[6], 'Mid-Day Nutrition & Textbook Packs', 'Child Nutrition', 180000, 162000, '2026-11-18', 'Chennai Fisherfolk Co-op', '260 nutrition & study packs delivered.', '/assets/docs/sample-disclosure.pdf', 'Admin Reviewed', 'Approved', 'Receipts matched.', userIds['ngo.vidya@sevasetu.org']],
      [ngoIds[7], campaignIds[7], 'Biosand Filter Media & Plumbing Kits', 'Water & Sanitation', 210000, 194000, '2026-11-22', 'Assam Rural Engineering Works', '180 household filters installed.', '/assets/docs/sample-disclosure.pdf', 'Admin Reviewed', 'Approved', 'Field logs verified.', userIds['ngo.swasthya@sevasetu.org']],
      [ngoIds[8], campaignIds[8], 'Paddy & Millet Grain Bank Stocking', 'Food Security', 160000, 148000, '2026-11-24', 'Odisha State Millet Collective', '4 village grain banks stocked.', '/assets/docs/sample-disclosure.pdf', 'Documents Submitted', 'Pending Review', 'Invoice submitted.', userIds['ngo.harit@sevasetu.org']]
    ];
    for (const u of utils) {
      db.run(
        `INSERT INTO fund_utilisation_reports (ngo_id, campaign_id, title, category, allocated_amount, spent_amount, expense_date,
          vendor_or_payee, description, bill_file_path, disclosure_level, admin_review_status, admin_notes, submitted_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        u
      );
    }

    // 7. Activities & 8. Evidence Records
    const activities = [
      [ngoIds[0], campaignIds[0], 'Solar Smart-Kit Handover at Velhe Block Schools', 'Installed 25 bilingual tablet hubs and trained 22 teachers across 18 primary schools.', '2026-11-12', 'Velhe Block, Pune, Maharashtra', 520, 188500, 'Approved', 'Geo-tagged photos and headmaster acknowledgements verified.', userIds['admin@sevasetu.org'], '2026-11-15T12:00:00Z'],
      [ngoIds[0], campaignIds[0], 'Teacher Phonics & STEM Pedagogy Workshop', 'Hands-on training session for 22 teachers using offline Marathi/Hindi STEM modules.', '2026-11-21', 'Bhor Taluka, Pune, Maharashtra', 320, 82400, 'Approved', 'Sign-in sheet and photos verified.', userIds['admin@sevasetu.org'], '2026-11-24T11:30:00Z'],
      [ngoIds[1], campaignIds[1], 'Peri-Urban Maternal Health Camp #14', 'Conducted Hb screening for 380 women and distributed prenatal supplements.', '2026-11-18', 'Peenya & Yeshwanthpur, Bengaluru, Karnataka', 380, 98000, 'Approved', 'Medical camp log and pharmacy dispatch matched.', userIds['admin@sevasetu.org'], '2026-11-20T16:10:00Z'],
      [ngoIds[3], campaignIds[2], 'Kutch Flood-Belt Ration Kit Distribution', 'Distributed 620 dry ration kits across 6 affected settlements.', '2026-11-26', 'Bhuj & Anjar, Gujarat', 620, 218000, 'Pending Review', 'Submitted; waiting for beneficiary sign-off sheets.', null, null],
      [ngoIds[5], campaignIds[5], 'South Delhi Anti-Rabies Vaccination Drive', 'Vaccinated 210 street dogs and treated 34 trauma cases.', '2026-11-29', 'Mehrauli & Vasant Kunj, New Delhi', 244, 62000, 'Pending Review', 'Pending evidence check.', null, null]
    ];
    const actIds = [];
    for (const a of activities) {
      const res = db.run(
        `INSERT INTO activities (ngo_id, campaign_id, title, description, activity_date, location, reported_beneficiaries,
          reported_expenses, review_status, review_notes, reviewed_by, reviewed_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        a
      );
      actIds.push(res.lastInsertRowid);
    }

    const evidences = [
      [actIds[0], ngoIds[0], 'Certificate', 'School Principal Acknowledgement Letters (18 Schools)', '/assets/docs/sample-disclosure.pdf', 'Admin Reviewed', 'Approved', 'Signed and stamped by school principals.'],
      [actIds[0], ngoIds[0], 'Bill/Invoice', 'SuryaEdu GST Tax Invoice #SE-442', '/assets/docs/sample-disclosure.pdf', 'Independently Audited', 'Approved', 'Matches audited ledger.'],
      [actIds[1], ngoIds[0], 'Attendance Sheet', 'Teacher Training Attendance Roster (44 Signatures)', '/assets/docs/sample-disclosure.pdf', 'Admin Reviewed', 'Approved', 'Verified.'],
      [actIds[2], ngoIds[1], 'Field Report', 'Camp #14 Clinical Screening Summary (Anonymised)', '/assets/docs/sample-disclosure.pdf', 'Admin Reviewed', 'Approved', 'Patient privacy preserved; aggregate counts verified.'],
      [actIds[3], ngoIds[3], 'Photograph', 'Ration Dispatch Trucks & Packing Warehouse', '/assets/docs/sample-disclosure.pdf', 'Documents Submitted', 'Pending Review', 'Awaiting beneficiary acknowledgement sheet.']
    ];
    for (const e of evidences) {
      db.run(
        `INSERT INTO evidence_records (activity_id, ngo_id, evidence_type, title, file_path, disclosure_level, verification_status, reviewer_notes)
         VALUES (?,?,?,?,?,?,?,?)`,
        e
      );
    }

    // 9. Volunteers & Volunteer Opportunities & 10. Applications
    db.run(
      `INSERT INTO volunteers (user_id, skills, interests, preferred_cities, availability, bio, emergency_ready, hours_contributed)
       VALUES (?,?,?,?,?,?,?,?)`,
      [
        userIds['volunteer@sevasetu.org'],
        JSON.stringify(['Web Development', 'Data Analysis', 'Teaching', 'Marathi Translation']),
        JSON.stringify(['Education', 'Disaster relief', 'Healthcare']),
        JSON.stringify(['Pune', 'Mumbai', 'Remote']),
        'Weekends & Evenings',
        'Full-stack software engineer passionate about transparent civic-tech and rural digital literacy.',
        1,
        28
      ]
    );

    const opps = [
      [ngoIds[0], 'Web Developer for Bilingual Student Portal', 'Build lightweight offline-ready Marathi/Hindi worksheet pages for rural teachers.', JSON.stringify(['Web Development', 'JavaScript', 'UI Design']), 'Education', 'Pune', 1, 0, '6 hrs/week (Remote)', 4, '2026-12-10', 'Open'],
      [ngoIds[1], 'Health Camp Data & Registration Coordinator', 'Digitise anonymised screening logs and assist patients at weekend mobile clinics.', JSON.stringify(['Data Analysis', 'Coordination', 'First Aid']), 'Healthcare', 'Bengaluru', 0, 0, 'Sundays (8 AM - 2 PM)', 8, '2026-12-14', 'Open'],
      [ngoIds[3], 'Emergency Flood Relief Logistics Volunteer', 'Rapid dispatch packing and helpline coordination during emergency alerts.', JSON.stringify(['Logistics', 'Crisis Response', 'Driving', 'Hindi/Gujarati']), 'Disaster relief', 'Ahmedabad', 0, 1, 'On-call Emergency Roster', 15, '2026-12-06', 'Open'],
      [ngoIds[4], 'Marathi & Hindi Bookkeeping Trainer', 'Guide women micro-entrepreneurs on UPI QR reconciliation and basic Excel.', JSON.stringify(['Teaching', 'Marathi Translation', 'Accounting']), 'Women empowerment', 'Mumbai', 0, 0, 'Saturdays (4 hrs)', 5, '2026-12-12', 'Open']
    ];
    const oppIds = [];
    for (const o of opps) {
      const res = db.run(
        `INSERT INTO volunteer_opportunities (ngo_id, title, description, required_skills, cause_category, city, is_remote, is_emergency, commitment, spots_total, start_date, status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        o
      );
      oppIds.push(res.lastInsertRowid);
    }

    db.run(
      `INSERT INTO volunteer_applications (opportunity_id, volunteer_user_id, ngo_id, motivation, status, attendance_status, hours_logged, certificate_issued, certificate_code, ngo_notes)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [oppIds[0], userIds['volunteer@sevasetu.org'], ngoIds[0], 'I can build offline HTML5/JS worksheets and Marathi UI templates.', 'Approved', 'Present', 16, 1, 'CERT-VS-2026-041', 'Delivered 12 Marathi math modules.']
    );

    // 11. Beneficiary Requests
    db.run(
      `INSERT INTO beneficiary_requests (request_code, beneficiary_user_id, matched_ngo_id, category, title, description, city, state, urgency, consent_given, status, ngo_response)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      ['HELP-2026-1041', userIds['beneficiary@sevasetu.org'], ngoIds[0], 'Education', 'School Tablet & Textbooks for Two Children', 'Seeking Class 6 & Class 8 bilingual study materials and solar lamp for evening studies in Igatpuri.', 'Nashik', 'Maharashtra', 'Normal', 1, 'Matched with NGO', 'VidyaSetu field coordinator scheduled kit delivery for Dec 12 at Igatpuri cluster centre.']
    );
    db.run(
      `INSERT INTO beneficiary_requests (request_code, beneficiary_user_id, matched_ngo_id, category, title, description, city, state, urgency, consent_given, status, ngo_response)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      ['HELP-2026-1042', userIds['beneficiary@sevasetu.org'], null, 'Medical assistance', 'Maternal Iron Supplement & Checkup Referral', 'Need affordable prenatal blood test and nutrition support near Nashik Road.', 'Nashik', 'Maharashtra', 'High', 1, 'Under Review', 'Being matched with verified healthcare NGOs in Maharashtra.']
    );

    // 12. Impact Reports
    const impactReports = [
      [ngoIds[0], campaignIds[0], 'Q3 FY26 Rural Digital Classroom Outcome Report', 'Oct–Nov 2026', '25 solar smart-kits deployed across 18 ZP schools; 840 students reached with 78% attendance improvement in remedial sessions.', 'Impact Report', 1200, 840, 300000, 270900, JSON.stringify(['18 schools equipped with offline solar tablets', '44 rural teachers trained in bilingual pedagogy', '840 students completed baseline literacy assessment']), 'Admin Reviewed'],
      [ngoIds[1], campaignIds[1], 'Annual Maternal Health & Screening Audit Summary', 'FY 2025–26', '24 mobile clinic camps completed across Bengaluru peri-urban wards; 1,460 patients screened with zero stock-out of essential iron kits.', 'Annual Report', 2000, 1460, 500000, 442000, JSON.stringify(['1,460 women screened for anaemia', '312 high-risk pregnancies referred to district hospitals', 'CA-audited expenditure disclosure published']), 'Independently Audited'],
      [ngoIds[3], campaignIds[2], 'Kutch Emergency Dry-Ration Dispatch Report', 'Nov 2026', '620 flood-affected families received 15-day fortified ration kits within 72 hours of local needs survey.', 'Financial Report', 800, 620, 260000, 218000, JSON.stringify(['620 ration kits distributed', '100% batch traceability maintained']), 'Self-Reported']
    ];
    for (const r of impactReports) {
      db.run(
        `INSERT INTO impact_reports (ngo_id, campaign_id, title, reporting_period, summary, report_type, planned_beneficiaries,
          beneficiaries_reached, planned_budget, reported_spent, key_outcomes, disclosure_level)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        r
      );
    }

    // 13. Complaints
    db.run(
      `INSERT INTO complaints (ticket_code, reporter_user_id, target_ngo_id, target_campaign_id, category, subject, description, escalation_level, status, admin_response, handled_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ['CMP-2026-301', userIds['donor@sevasetu.org'], ngoIds[4], campaignIds[4], 'Inaccurate Information', 'Clarification requested on Form 10B renewal status', 'Noticed 80G certificate listed as Renewal In Progress; requested clarity before donating.', 'Tier 2 - Compliance Review', 'Action Taken', 'NGO status updated to "Additional Information Required" and 80G badge reflects renewal status transparently.', userIds['admin@sevasetu.org']]
    );

    // 14. Notifications
    const notifs = [
      [userIds['donor@sevasetu.org'], 'Donation Journey Updated', 'VidyaSetu published an Admin Reviewed activity report for Solar Smart-Kits.', 'transparency', '/pages/impact-tracker.html'],
      [userIds['volunteer@sevasetu.org'], 'Volunteer Application Approved', 'VidyaSetu Shikshan Sanstha approved your application for Web Developer.', 'volunteer', '/pages/dashboard-volunteer.html'],
      [userIds['beneficiary@sevasetu.org'], 'NGO Matched to Your Request', 'VidyaSetu Shikshan Sanstha responded to HELP-2026-1041.', 'assistance', '/pages/dashboard-beneficiary.html'],
      [userIds['ngo.vidya@sevasetu.org'], 'New ₹15,000 Simulated UPI Donation', 'Campaign "Solar Smart-Kits" received a new contribution.', 'donation', '/pages/dashboard-ngo.html']
    ];
    for (const nf of notifs) {
      db.run('INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)', nf);
    }

    // 15. Feedback
    const feedbacks = [
      [ngoIds[0], userIds['beneficiary@sevasetu.org'], 'Sunita Pawar', 'Beneficiary', 5, 'Teachers received the solar tablets on time and Marathi audio lessons help our children study after sunset.', 0, 'Published'],
      [ngoIds[0], userIds['volunteer@sevasetu.org'], 'Siddharth Patel', 'Volunteer', 5, 'Well-organised engineering requirements and transparent reporting of volunteer hours.', 0, 'Published'],
      [ngoIds[1], userIds['donor@sevasetu.org'], 'Ananya Iyer', 'Donor', 5, 'Loved seeing the batch diagnostic bills and clear distinction between audited and self-reported figures.', 0, 'Published'],
      [ngoIds[3], userIds['donor@sevasetu.org'], 'Ananya Iyer', 'Donor', 4, 'Fast relief dispatch; looking forward to seeing uploaded co-op invoices reviewed by admin.', 0, 'Published']
    ];
    for (const fb of feedbacks) {
      db.run('INSERT INTO feedback (ngo_id, user_id, author_name, author_role, rating, comment, is_anonymous, moderation_status) VALUES (?,?,?,?,?,?,?,?)', fb);
    }

    // 16. Events
    const events = [
      [ngoIds[0], 'Pune Rural EdTech Volunteer Orientation', 'Onboarding meetup for curriculum, Marathi translation, and web volunteers.', 'Volunteer Drive', '2026-12-14T10:00:00', 'Pune', 'Shivajinagar Civic Hall & Online'],
      [ngoIds[1], 'Community Anaemia Awareness & Screening Camp', 'Free haemoglobin testing and nutrition counselling camp.', 'NGO Activity', '2026-12-18T09:00:00', 'Bengaluru', 'Peenya Sector 2 Community Ground'],
      [ngoIds[3], 'Winter Blanket & Ration Packing Drive', 'Join volunteers to assemble 300 emergency winter kits.', 'Community Programme', '2026-12-20T08:30:00', 'Ahmedabad', 'Navrangpura Relief Depot'],
      [ngoIds[5], 'Compassionate Neighbourhoods Adoption & Vaccination Fair', 'Meet vaccinated rescue pups and learn community animal care.', 'Fundraising Event', '2026-12-22T11:00:00', 'New Delhi', 'Vasant Kunj Nature Park']
    ];
    for (const ev of events) {
      db.run('INSERT INTO events (ngo_id, title, description, event_type, event_date, city, venue) VALUES (?,?,?,?,?,?,?)', ev);
    }

    // 17. Collaborations
    const collabs = [
      [ngoIds[0], 'Seeking Rural Health NGO Partner for School Eye Screening', 'Education', 'Joint Activity', 'VidyaSetu covers 18 ZP schools in Velhe/Bhor and seeks a healthcare NGO to co-host student vision screening.', 'Pune', 'Open', JSON.stringify([ngoIds[1]])],
      [ngoIds[3], 'Shared Volunteer Roster for Monsoon & Winter Relief Logistics', 'Disaster relief', 'Disaster Coordination', 'Looking to coordinate standby transport and bilingual helpline volunteers across Gujarat & Maharashtra.', 'Ahmedabad', 'Open', JSON.stringify([])]
    ];
    for (const cl of collabs) {
      db.run('INSERT INTO collaborations (ngo_id, title, cause_category, collaboration_type, description, city, status, interested_ngo_ids) VALUES (?,?,?,?,?,?,?,?)', cl);
    }

    // 18. Emergency SOS sample (masked PII)
    db.run(
      `INSERT INTO sos_emergencies (sos_code, reporter_user_id, reporter_name, contact_phone_masked, category, description, city, area, location_consent, latitude, longitude, assigned_ngo_id, status, response_notes, disclaimer_acknowledged)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      ['SOS-2026-901', userIds['beneficiary@sevasetu.org'], 'Sunita P. (Verified Account)', '+91-98XXXX0008', 'Food Emergency', 'Urgent dry ration support needed for 4 elderly neighbours after temporary daily-wage disruption.', 'Nashik', 'Igatpuri Ward 3', 1, 19.6967, 73.5626, ngoIds[3], 'Assigned', 'Asha Annapurna partner volunteer contacted local cluster lead. Note: Non-medical civic support.', 1]
    );

    // 19. Saved items for demo donor
    db.run('INSERT INTO saved_items (user_id, item_type, item_id) VALUES (?,?,?)', [userIds['donor@sevasetu.org'], 'ngo', ngoIds[0]]);
    db.run('INSERT INTO saved_items (user_id, item_type, item_id) VALUES (?,?,?)', [userIds['donor@sevasetu.org'], 'campaign', campaignIds[1]]);

    // 20. Official Government Schemes & Public Connectivity (Strictly labelled external official sources)
    const schemes = [
      ['NGO Darpan (NITI Aayog)', 'NITI Aayog, Government of India', 'NGOs', 'Registration & Grants', 'Official national portal assigning Unique IDs to VOs/NGOs for transparency and government grant applications.', 'Registered Trusts, Societies, and Section 8 Companies with valid registration & PAN.', 'https://ngodarpan.gov.in/', 'Official Portal: ngodarpan.gov.in (No scraping; external link)', 'All India', '011-23096776'],
      ['Ayushman Bharat – PM-JAY', 'Ministry of Health & Family Welfare', 'Beneficiaries', 'Healthcare', 'Provides cashless secondary and tertiary hospitalisation cover up to ₹5 lakh per family per year at empanelled hospitals.', 'Check eligibility officially via PM-JAY portal using SECC/ration records. SevaSetu does not certify eligibility.', 'https://pmjay.gov.in/', 'Official Portal: pmjay.gov.in', 'All India', '14555'],
      ['National Scholarship Portal (NSP)', 'Ministry of Electronics & IT / Education', 'Beneficiaries', 'Education', 'Single official portal for pre-matric, post-matric, and merit-cum-means scholarships across central & state departments.', 'Students meeting income, attendance, and academic criteria on NSP guidelines.', 'https://scholarships.gov.in/', 'Official Portal: scholarships.gov.in', 'All India', '0120-6619540'],
      ['PM POSHAN / NFSA Ration Services', 'Department of Food & Public Distribution', 'Beneficiaries', 'Food', 'Subsidised food grains and One Nation One Ration Card portability for eligible Antyodaya and Priority Households.', 'Ration card holders registered under NFSA state food portals.', 'https://nfsa.gov.in/', 'Official Portal: nfsa.gov.in', 'All India', '1967'],
      ['Mission Shakti & Women Helpline 181', 'Ministry of Women & Child Development', 'Beneficiaries', 'Women Safety', 'Integrated One Stop Centres (Sakhi) providing medical, legal, counselling, and temporary shelter support for women in distress.', 'All women facing violence or distress can contact 181 or visit the nearest One Stop Centre.', 'https://wcd.nic.in/', 'Official Portal: wcd.nic.in', 'All India', '181 / 1091'],
      ['Childline 1098 & Mission Vatsalya', 'Ministry of Women & Child Development', 'Beneficiaries', 'Child Protection', '24-hour emergency outreach service for children in need of care, protection, and rehabilitation.', 'Any child in distress or concerned citizen reporting child welfare emergencies.', 'https://cara.wcd.gov.in/', 'Official Portal: wcd.nic.in / Dial 1098', 'All India', '1098'],
      ['NDMA Disaster Management & Sachet Alerts', 'National Disaster Management Authority', 'Both', 'Disaster Relief', 'Official early-warning alerts, state disaster response force contacts, and preparedness guidelines.', 'Open public access for citizens and disaster relief NGOs.', 'https://ndma.gov.in/', 'Official Portal: ndma.gov.in', 'All India', '1078 / 112'],
      ['CPGRAMS Public Grievance Portal', 'DARPG, Government of India', 'Both', 'Public Grievance', 'Official centralised portal to lodge and track grievances relating to public authorities and central/state services.', 'Open to any Indian citizen for public service grievances.', 'https://pgportal.gov.in/', 'Official Portal: pgportal.gov.in', 'All India', '1800-11-1555'],
      ['MCA CSR & Section 8 Registry', 'Ministry of Corporate Affairs', 'NGOs', 'Corporate & CSR Compliance', 'Official corporate & Section 8 non-profit registry and CSR-1 registration portal.', 'Section 8 companies and CSR-eligible implementing agencies.', 'https://www.mca.gov.in/', 'Official Portal: mca.gov.in', 'All India', '0124-4832500'],
      ['myScheme National Discovery Portal', 'Digital India / MeitY', 'Beneficiaries', 'Welfare Discovery', 'Official Government of India discovery portal to check central and state welfare schemes across categories.', 'Check exact criteria directly on myscheme.gov.in.', 'https://www.myscheme.gov.in/', 'Official Portal: myscheme.gov.in', 'All India', '—']
    ];
    for (const sc of schemes) {
      db.run(
        `INSERT INTO government_schemes (name, ministry, audience, category, summary_simple, eligibility_summary, official_portal_url, source_label, state_scope, helpline)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        sc
      );
    }

    // 21. Assistant Multilingual Configs (8 languages)
    const assistantConfigs = [
      ['en', 'English', 'Namaste! I am SevaSetu Sahayak. Ask me how to verify NGOs, donate via simulated UPI, volunteer, or find government welfare portals.', 'In life-threatening emergencies, call 112 (Emergency), 108 (Ambulance), 1091 (Women), or 1098 (Childline) immediately.'],
      ['hi', 'हिन्दी (Hindi)', 'नमस्ते! मैं सेवासेतु सहायक हूँ। एनजीओ सत्यापन, यूपीआई दान ट्रैकिंग, स्वयंसेवा, सहायता अनुरोध या सरकारी योजनाओं के बारे में पूछें।', 'जानलेवा आपात स्थिति में तुरंत 112 (आपातकाल), 108 (एम्बुलेंस), 1091 (महिला हेल्पलाइन) या 1098 (चाइल्डलाइन) पर कॉल करें।'],
      ['mr', 'मराठी (Marathi)', 'नमस्कार! मी सेवासेतू सहाय्यक आहे. एनजीओ पडताळणी, यूपीआय देणगी ट्रॅकर, स्वयंसेवा, मदत विनंती किंवा सरकारी योजनांबद्दल विचारा.', 'जीवघेण्या आपत्कालीन परिस्थितीत कृपया ताबडतोब 112, 108 (रुग्णवाहिका), 1091 किंवा 1098 वर कॉल करा.'],
      ['gu', 'ગુજરાતી (Gujarati)', 'નમસ્તે! હું સેવાસેતુ સહાયક છું. NGO ચકાસણી, UPI દાન ટ્રેકિંગ, સ્વયંસેવા અથવા સરકારી યોજનાઓ વિશે પૂછો.', 'જીવલેણ કટોકટીમાં તરત જ 112, 108, 1091 અથવા 1098 પર કૉલ કરો.'],
      ['ta', 'தமிழ் (Tamil)', 'வணக்கம்! நான் சேவாசேது உதவியாளர். NGO சரிபார்ப்பு, UPI நன்கொடை கண்காணிப்பு, தன்னார்வத் தொண்டு அல்லது அரசு திட்டங்கள் பற்றி கேளுங்கள்.', 'அவசர உயிர் ஆபத்து நிலையில் உடனடியாக 112, 108, 1091 அல்லது 1098 ஐ அழைக்கவும்.'],
      ['te', 'తెలుగు (Telugu)', 'నమస్తే! నేను సేవాసేతు సహాయకుడిని. NGO ధృవీకరణ, UPI విరాళం ట్రాకింగ్, వాలంటీర్ సేవ లేదా ప్రభుత్వ పథకాల గురించి అడగండి.', 'ప్రాణాపాయ అత్యవసర పరిస్థితుల్లో వెంటనే 112, 108, 1091 లేదా 1098 కు కాల్ చేయండి.'],
      ['bn', 'বাংলা (Bengali)', 'নমস্কার! আমি সেবাসেতু সহায়ক। এনজিও যাচাইকরণ, ইউপিআই অনুদান ট্র্যাকিং, স্বেচ্ছাসেবা বা সরকারি প্রকল্প সম্পর্কে জিজ্ঞাসা করুন।', 'প্রাণঘাতী জরুরি অবস্থায় অনুগ্রহ করে অবিলম্বে 112, 108, 1091 বা 1098 নম্বরে কল করুন।'],
      ['kn', 'ಕನ್ನಡ (Kannada)', 'ನಮಸ್ಕಾರ! ನಾನು ಸೇವಾಸೇತು ಸಹಾಯಕ. ಎನ್‌ಜಿಒ ಪರಿಶೀಲನೆ, ಯುಪಿಐ ದೇಣಿಗೆ ಟ್ರ್ಯಾಕಿಂಗ್, ಸ್ವಯಂಸೇವೆ ಅಥವಾ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ.', 'ಜೀವಾಪಾಯದ ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ತಕ್ಷಣ 112, 108, 1091 ಅಥವಾ 1098 ಗೆ ಕರೆ ಮಾಡಿ.']
    ];
    for (const ac of assistantConfigs) {
      db.run('INSERT INTO assistant_configs (language_code, language_name, welcome_message, emergency_notice) VALUES (?,?,?,?)', ac);
    }

    // 22. Initial Audit Logs
    db.run(
      `INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
       VALUES (?,?,?,?,?,?,?)`,
      [userIds['admin@sevasetu.org'], 'super_admin', 'VERIFY_NGO_APPROVED', 'ngo', ngoIds[0], 'Initial statutory verification completed for VidyaSetu Shikshan Sanstha.', '127.0.0.1']
    );
  });

  ensureStoriesSeeded();

  return { seeded: true, message: 'SevaSetu database seeded successfully' };
}

function ensureStoriesSeeded() {
  const existing = db.get('SELECT COUNT(*) AS count FROM blogs');
  if (existing && existing.count > 0) return { seeded: false };

  const verifiedNgos = db.all("SELECT id, owner_user_id, name FROM ngos WHERE verification_status = 'Verified' ORDER BY id ASC");
  if (!verifiedNgos.length) return { seeded: false };

  const byName = (part) => verifiedNgos.find((n) => n.name.includes(part)) || verifiedNgos[0];
  const vidya = byName('VidyaSetu');
  const swasthya = byName('SwasthyaCare');
  const asha = byName('Asha');
  const kaveri = byName('Kaveri');
  const brahma = byName('Brahmaputra');

  const stories = [
    [
      vidya.id,
      vidya.owner_user_id,
      'How Evening Solar Study Hubs Helped 140 First-Generation Learners in Velhe',
      'how-evening-solar-study-hubs-velhe',
      'Success Stories',
      'A closer look at how community-run solar study lamps transformed post-sunset reading habits across 18 Zilla Parishad hamlets.',
      'Before solar study hubs arrived in Velhe block, evening homework ended at sunset for most rural households.\n\nWith community-donated portable solar lamps and bilingual Marathi-English audio worksheets, 140 first-generation students completed daily remedial math and reading practice this quarter. Local teachers tracked attendance weekly, and parents joined monthly open-house reviews to inspect equipment and progress logs.',
      '/assets/images/hero-impact.jpg',
      JSON.stringify(['/assets/images/hero-impact.jpg', '/assets/images/cause-education.jpg']),
      'Published'
    ],
    [
      kaveri.id,
      kaveri.owner_user_id,
      'Bridge Classrooms for Coastal Children: Keeping Learning Alive Beyond Monsoon',
      'bridge-classrooms-coastal-children-chennai',
      'Education',
      'Evening bridge tutors and weather-proof tablet kits supporting 350 school-going children in Chennai fisherfolk settlements.',
      'Seasonal migration and coastal weather often interrupt foundational schooling for young learners along Tamil Nadu’s coast.\n\nOur verified community educators run 2-hour evening bridge sessions equipped with offline Tamil & English phonics modules, mid-day millet nutrition packs, and quarterly parent progress scorecards.',
      '/assets/images/cause-education.jpg',
      JSON.stringify(['/assets/images/cause-education.jpg', '/assets/images/hero-impact.jpg']),
      'Published'
    ],
    [
      brahma.id,
      brahma.owner_user_id,
      '15,000 Native Saplings & Biosand Clean Water Filters Along River Islands',
      'native-saplings-biosand-water-filters-assam',
      'Environment',
      'Flood-resilient native riverbank plantation paired with 250 household biosand filters built alongside village youth.',
      'River-island families face dual climate shocks every monsoon: bank erosion and contaminated well water.\n\nBy training local youth masons to fabricate low-cost biosand gravel filters and planting 15,000 flood-tolerant native bamboo and vetiver saplings along embankments, villages achieved clean drinking water at household level while reinforcing soil stability.',
      '/assets/images/cause-environment.jpg',
      JSON.stringify(['/assets/images/cause-environment.jpg', '/assets/images/cause-relief.jpg']),
      'Published'
    ],
    [
      swasthya.id,
      swasthya.owner_user_id,
      'Inside Mobile Clinic #14: Screening 1,460 Women for Anaemia in Bengaluru',
      'mobile-clinic-14-anaemia-screening-bengaluru',
      'Healthcare',
      'Field report from weekly mobile primary diagnostics delivering haemoglobin checks and prenatal supplements at construction sites.',
      'Daily-wage expectant mothers rarely get time off during clinic hours for routine blood screening.\n\nSwasthyaCare’s solar-equipped mobile medical van brings doctors, lab technicians, point-of-care haemoglobin analysers, and 90-day iron-folic kits directly into peri-urban labour settlements—with every batch invoice and anonymised screening count logged on SevaSetu.',
      '/assets/images/cause-healthcare.jpg',
      JSON.stringify(['/assets/images/cause-healthcare.jpg']),
      'Published'
    ],
    [
      asha.id,
      asha.owner_user_id,
      'Winter Blanket & Rapid Ration Packing Drive: 620 Kits Dispatched in 72 Hours',
      'winter-blanket-ration-packing-drive-gujarat',
      'Events',
      'Community volunteers teamed up in Ahmedabad to sort, batch-tag, and dispatch emergency dry rations and clean water filters.',
      'Over 45 citizen volunteers joined our Ahmedabad relief depot this weekend to assemble 620 fortnightly dry-ration kits (fortified flour, lentils, cooking oil, ORS, and ceramic water filters).\n\nEvery crate carried a batch sticker linked to our NGO transparency ledger, and upcoming December orientation slots remain open under Volunteer Opportunities.',
      '/assets/images/cause-relief.jpg',
      JSON.stringify(['/assets/images/cause-relief.jpg', '/assets/images/cause-women.jpg']),
      'Published'
    ],
    [
      vidya.id,
      vidya.owner_user_id,
      'How Every ₹1,000 Contribution Funded Solar Smart-Kits: Q3 Audited Breakdown',
      'fund-utilisation-solar-smart-kits-q3-breakdown',
      'Fund Utilization',
      'Complete rupee-by-rupee breakdown showing hardware GST invoices, teacher training logistics, and CA-certified expenditure.',
      'Radical transparency means donors see exact vendor bills alongside field photos.\n\nOut of ₹3,45,000 collected on SevaSetu for Campaign #1, ₹1,88,500 covered 25 solar tablet charging hubs (SuryaEdu GST Inv #SE-442) and ₹82,400 funded 3-day bilingual teacher workshops—keeping overhead strictly under 9% and leaving ₹74,100 earmarked for Batch 2 rural schools.',
      '/assets/images/cause-women.jpg',
      JSON.stringify(['/assets/images/cause-women.jpg', '/assets/images/cause-education.jpg']),
      'Published'
    ]
  ];

  for (const s of stories) {
    db.run(
      `INSERT INTO blogs (ngo_id, author_user_id, title, slug, category, summary, content, image_url, gallery_images, status)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      s
    );
  }
  return { seeded: true, count: stories.length };
}

module.exports = { seedIfEmpty, ensureStoriesSeeded };
