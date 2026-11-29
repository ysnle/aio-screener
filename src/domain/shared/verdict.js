// A rule judgement in one shape, read by the screen and by the AI contexts alike: { id, name, label, tone, known, waiting }.
// `known: false` is a judgement whose series are not collected yet. It is not a state the reader can act on, so it never
// stands on the face as a chip and never enters an AI packet; it is one "수집 대기" row among the raw numbers.

/** @param {{id:string,name:string,label:string,tone?:string,known?:boolean,waiting?:string}} input */
export const verdict = ({ id, name, label, tone = 'neutral', known = true, waiting = '' }) => Object.freeze({ id, name, label, tone, known, waiting });

/** The judgements that stand on the face and in an AI packet. */
export const shownVerdicts = (list = []) => list.filter((item) => item && item.known !== false);

/** [label, value] raw-table rows for the judgements waiting on data. */
export const waitingRows = (list = []) => list.filter((item) => item && item.known === false).map((item) => [`${item.name} 판정`, `수집 대기${item.waiting ? ` — ${item.waiting}` : ''}`]);

/** "name label, name label" of the shown judgements; '' when none. */
export const verdictWords = (list = []) => shownVerdicts(list).map((item) => `${item.name} ${item.label}`).join(', ');
