const API_URL = import.meta.env.VITE_API_URL;

// Small fetch wrapper: returns the JSON body, or throws an Error with
// `message` and field `errors` from the server
export const request = async (path, { method = "GET", body, token, headers = {} } = {}) => {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error(
      import.meta.env.DEV
        ? `Cannot reach the server at ${API_URL}. Start it with "npm run dev" in the server folder.`
        : "Cannot reach the server. Please try again later."
    ), { errors: {} });
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.message || "Something went wrong"), {
      status: response.status,
      errors: data.errors || {},
    });
  }
  return data;
};

export const registerUser = (form) => request("/auth/register", { method: "POST", body: form });

export const loginUser = (form) => request("/auth/login", { method: "POST", body: form });

export const getCurrentUser = (token) => request("/auth/me", { token });
