export const DAY_MS = 86_400_000;
/** Exact 24-hour days, so a 365-day term is 365 days in leap years too. */
export const addDays = (date, days) => new Date(new Date(date).getTime() + days * DAY_MS);
export const minutesFromNow = (minutes) => new Date(Date.now() + minutes * 60_000);
export const istDayStart = (day) => new Date(`${day}T00:00:00+05:30`);
export const istDayEnd = (day) => new Date(istDayStart(day).getTime() + 86_400_000);
export const formatDate = (date) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(date);
export const formatDateTime = (date) =>
  date ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(date) : '';
export const rupees = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(paise / 100);
