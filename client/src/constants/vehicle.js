// Allowed values for vehicle forms. Keep the ids in sync with server/constants/vehicle.js
// Choosing "other" shows a text box for `type_other`
export const VEHICLE_TYPES = [
  { id: "car", label: "Car" },
  { id: "bike", label: "Bike" },
  { id: "rickshaw", label: "Rickshaw" },
  { id: "truck", label: "Truck" },
  { id: "bus", label: "Bus" },
  { id: "other", label: "Other" },
];

export const RELATIONS = [
  { id: "father", label: "Father" },
  { id: "mother", label: "Mother" },
  { id: "husband", label: "Husband" },
  { id: "wife", label: "Wife" },
  { id: "son", label: "Son" },
  { id: "daughter", label: "Daughter" },
  { id: "brother", label: "Brother" },
  { id: "sister", label: "Sister" },
  { id: "relative", label: "Relative" },
  { id: "friend", label: "Friend" },
  { id: "driver", label: "Driver" },
  { id: "other", label: "Other" },
];

export const MAX_CONTACTS = 5;

// Falls back to "Self" style capitalisation for values no longer in the list
export const labelOf = (list, id) =>
  list.find((item) => item.id === id)?.label || (id ? id.charAt(0).toUpperCase() + id.slice(1) : "");
