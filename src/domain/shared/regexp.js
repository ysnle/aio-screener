// The one regular-expression escape: a name, ticker or keyword matched literally inside a built pattern.
export const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
