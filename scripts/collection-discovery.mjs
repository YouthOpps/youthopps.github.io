// A publisher may cover many destinations. Neither field describes eligibility.
export function groupLocations(records, publisherCountry) {
  const destinations = new Map();
  const publishers = new Map();
  function add(groups, code, record) {
    if (!groups.has(code)) groups.set(code, []);
    groups.get(code).push(record);
  }
  for (const record of records) {
    add(publishers, publisherCountry(record) || 'unknown', record);
    const hosts = record.host_countries;
    for (const code of hosts.length ? new Set(hosts) : ['unknown']) {
      add(destinations, code, record);
    }
  }
  return {destinations, publishers};
}

// A combined label such as "et/en" does not identify a single language.
export function textLanguage(value) {
  if (!value || typeof value !== 'string') return 'und';
  try {
    return Intl.getCanonicalLocales(value)[0] || 'und';
  } catch (error) {
    if (error instanceof RangeError) return 'und';
    throw error;
  }
}

export const categoryTitles = {
  scholarships: 'Scholarships and study funding',
  internships: 'Internships and work placements',
  volunteering: 'Volunteering opportunities and projects',
  training: 'Training courses and programmes',
  jobs: 'Jobs and early-career opportunities',
  competitions: 'Competitions and calls for entries',
  grants: 'Grants and project funding',
  fellowships: 'Fellowships and research programmes',
  other: 'Other opportunities for young people',
};

export function collectionDescription(pageTitle, count, publisher) {
  const listings = count === 1 ? '1 listing' : `${count} listings`;
  const guidance = publisher ?
      'Check the destination and who can apply on the original announcement. The country refers to the publisher.' :
      'Review the deadlines and eligibility details, then follow the original source for application instructions.';
  return `${pageTitle}. Browse ${listings}. ${guidance}`;
}

export const categoryGuidance = {
  scholarships: 'Check the study level and intake first. Compare tuition coverage, living costs and travel support, then check whether the award needs a separate application for admission.',
  internships: 'Compare the placement dates with your course timetable. Check whether you must remain enrolled, who signs the training agreement and which costs the host covers.',
  volunteering: 'Confirm the host, time commitment and responsibilities. Ask which travel, housing, meals and insurance costs you would have to cover yourself.',
  training: 'Check the teaching language, required experience and format. For an in-person course, compare the venue and attendance dates with the travel and accommodation terms.',
  jobs: 'Check the work location, contract type and required experience. Confirm language and work authorization requirements on the original vacancy before preparing your application.',
  competitions: 'Read the entry rules before creating a submission. Check whether teams can enter, how the organizers handle rights to your work and which time zone applies to the deadline.',
  grants: 'Check who can submit the proposal. Some calls fund institutions or teams. Compare eligible expenses, matching funds and reporting duties before preparing a budget.',
  fellowships: 'Match the fellowship to your career stage and proposed project. Check whether you need a host invitation, references or a separate nomination before the submission date.',
  other: 'Start with the original announcement. Check the organizer, intended participants, dates and application process before sharing any documents.',
};
