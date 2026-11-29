// Small in-memory limiter for public forms: at most `max` requests per IP in `windowMs`.
// Resets when the server restarts; enough to stop someone filling the table with junk.
export const rateLimit = ({ max, windowMs, message }) => {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({ success: false, message });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
};
