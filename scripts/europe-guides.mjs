// European destinations follow UN M49, including the UK and non-EU countries.
const europe = new Set((
  'AX AL AD AT BY BE BA BG HR CZ DK EE FO FI FR DE GI GR GG VA HU IS IE IM ' +
  'IT JE LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SJ SE ' +
  'CH UA GB'
).split(' '));

export const europeGuides = [
  {
    route: '/study-in-europe/',
    title: 'Study in Europe: scholarships and mobility programmes',
    description: 'Find scholarships for study in Europe and learn where to check exchange programmes, admissions and funding.',
    category: 'scholarships',
    intro: 'Start with a destination and level of study, then check admission and funding separately. Some scholarships require an admission offer before you can apply.',
    link: 'https://education.ec.europa.eu/study-in-europe',
    linkLabel: 'European Commission guide to studying in Europe',
    checkTitle: 'Plan admission and funding together',
    checks: [
      'Write down the course intake, language requirement and admissions deadline for each institution.',
      'Check whether you apply directly or need a nomination from your current institution. Ask when you can expect an admission decision.',
      'Match each funding deadline to that date. If an award asks for an offer letter, check whether a conditional offer is accepted.',
    ],
  },
  {
    route: '/internships-in-europe/',
    title: 'Internships in Europe for students and graduates',
    description: 'Browse internships with a known European destination and a published deadline, then check eligibility at the original source.',
    category: 'internships',
    intro: 'Compare host destinations and check student or graduate status, language requirements, pay and work authorization on the original listing. A European destination says nothing about who can apply.',
    link: 'https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/traineeships-abroad-for-students',
    linkLabel: 'Erasmus+ traineeships for students',
    checkTitle: 'Compare two placements',
    checks: [
      'Record the actual work location, start date, duration and weekly hours. A publisher may recruit for a different country.',
      'Check whether the host requires current enrolment or accepts graduates. If you need course credit, ask your institution about the agreement before accepting.',
      'Subtract rent, commuting and insurance from the stated allowance. Ask the host which expenses are reimbursed and when.',
    ],
  },
  {
    route: '/scholarships-in-europe/',
    title: 'Scholarships in Europe: deadlines and application links',
    description: 'Find scholarships with a known European study destination and a published deadline. Check funding and eligibility with the original publisher.',
    category: 'scholarships',
    intro: 'Compare what each award covers. Tuition, living costs, travel and insurance may be funded separately. Check nationality, residence and study-level rules before applying.',
    link: 'https://education.ec.europa.eu/study-in-europe/planning-your-studies/scholarships-and-funding',
    linkLabel: 'European Commission guide to scholarships and funding',
    checkTitle: 'Calculate the funding gap',
    checks: [
      'List the full tuition and compulsory fees for the award period. Apply any fee waiver only to the fees it covers.',
      'Multiply the monthly stipend by the number of funded months. Compare that with housing and living costs over the whole study period.',
      'Check travel and insurance separately. Record the first payment date and any renewal conditions before relying on second-year funding.',
    ],
  },
];

export function hasEuropeanDestination(record) {
  return record.host_countries.some(country => europe.has(country));
}
