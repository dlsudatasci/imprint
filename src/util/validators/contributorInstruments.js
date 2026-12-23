// The NASA-TLX and the exit questionnaire are for contributors only. The role must come
// from the database, since an admin can change it after sign-in. A missing role is a
// contributor.
export function takesContributorInstruments(role) {
  return role !== "annotator";
}

export const CONTRIBUTOR_ONLY_MESSAGE = "This questionnaire is for contributors only.";
