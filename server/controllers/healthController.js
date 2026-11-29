export const getHealth = (req, res) => {
  res.json({ status: "ok", message: "Movepin API is running" });
};
