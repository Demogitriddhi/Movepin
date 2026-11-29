import { request } from "./authApi.js";

export const getMyVehicles = (token) => request("/vehicles", { token });

export const addVehicle = (token, vehicle) => request("/vehicles", { method: "POST", body: vehicle, token });

// Send only the fields that change
export const updateVehicle = (token, id, changes) =>
  request(`/vehicles/${id}`, { method: "PATCH", body: changes, token });

// status: "active" | "inactive"
export const setVehicleStatus = (token, id, status) =>
  request(`/vehicles/${id}/status`, { method: "PATCH", body: { status }, token });

// Permanent: removes the vehicle and its phone numbers
export const deleteVehicle = (token, id) => request(`/vehicles/${id}`, { method: "DELETE", token });

// No login: the website's "Register Vehicle" form. Saved without an account.
export const registerVehiclePublic = (vehicle) => request("/public/vehicles", { method: "POST", body: vehicle });
