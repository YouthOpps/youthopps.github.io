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
  },
  {
    route: '/internships-in-europe/',
    title: 'Internships in Europe for students and graduates',
    description: 'Browse internships with a known European destination and a published deadline, then check eligibility at the original source.',
    category: 'internships',
    intro: 'Compare host destinations and check student or graduate status, language requirements, pay and work authorization on the original listing. A European destination says nothing about who can apply.',
    link: 'https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/traineeships-abroad-for-students',
    linkLabel: 'Erasmus+ traineeships for students',
  },
  {
    route: '/scholarships-in-europe/',
    title: 'Scholarships in Europe: deadlines and application links',
    description: 'Find scholarships with a known European study destination and a published deadline. Check funding and eligibility with the original publisher.',
    category: 'scholarships',
    intro: 'Compare what each award covers. Tuition, living costs, travel and insurance may be funded separately. Check nationality, residence and study-level rules before applying.',
    link: 'https://education.ec.europa.eu/study-in-europe/planning-your-studies/scholarships-and-funding',
    linkLabel: 'European Commission guide to scholarships and funding',
  },
];

export function hasEuropeanDestination(record) {
  return record.host_countries.some(country => europe.has(country));
}
