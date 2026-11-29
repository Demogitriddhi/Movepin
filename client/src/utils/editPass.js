// Owners without an account: after the PIN is checked once, this browser keeps an edit pass
// for that QR, so they can open and edit their details any time without typing the PIN again.
const key = (qrToken) => `movepin_edit_${qrToken}`;

export const getEditPass = (qrToken) => localStorage.getItem(key(qrToken));
export const saveEditPass = (qrToken, editToken) => localStorage.setItem(key(qrToken), editToken);
export const clearEditPass = (qrToken) => localStorage.removeItem(key(qrToken));
