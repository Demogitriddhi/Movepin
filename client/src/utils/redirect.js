// Only allow paths inside this site (e.g. /q/abc) so a ?redirect= link cannot send people elsewhere
export const safeRedirect = (value) =>
  value && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
